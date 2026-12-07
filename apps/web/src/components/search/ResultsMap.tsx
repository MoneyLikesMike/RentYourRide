import { useEffect, useMemo, useRef, useState } from 'react';
import type { SearchListing } from '../../search/filters';
import { distanceKm } from '../../utils/listingCardMeta';
import { APPROXIMATE_RADIUS_M, gestureHandling, useGoogleMapsApi, type MapsApi } from '../googleMaps';
import { LocateIcon, SearchIcon } from '../ui/icons';

export type MapArea = { latitude: number; longitude: number; radiusKm: number };

type Props = {
  listings: SearchListing[];
  center: { lat: number; lng: number } | null;
  /** Highlighted by hovering a card or clicking a pin. */
  activeId: string | null;
  onSelect: (id: string) => void;
  /** Re-run the search for the area on screen. */
  onSearchArea: (area: MapArea) => void;
  searchAsMove: boolean;
  onSearchAsMoveChange: (on: boolean) => void;
  /** Called once if the map can't load, so the page can say so. */
  onFailed?: () => void;
};

type Item = { id: string; price: number; instant: boolean; title: string; position: google.maps.LatLngLiteral };

const CLUSTER_PX = 46;
/** Padding around all pins when fitting the map to results. */
const FIT_PADDING = 64;
/** Closest zoom the fit will choose, so a cluster of rides on one street still shows the neighbourhood. */
const MAX_FIT_ZOOM = 13;

function reducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function createOverlay(api: MapsApi) {
  class Overlay extends api.maps.OverlayView {
    host = document.createElement('div');
    entries: Array<{ el: HTMLElement; position: google.maps.LatLngLiteral }> = [];
    constructor() {
      super();
      this.host.className = 'rm-host';
    }
    onAdd() {
      this.getPanes()?.overlayMouseTarget.appendChild(this.host);
    }
    draw() {
      const proj = this.getProjection();
      if (!proj) return;
      for (const { el, position } of this.entries) {
        const pt = proj.fromLatLngToDivPixel(new api.core.LatLng(position));
        if (!pt) continue;
        el.style.left = `${pt.x}px`;
        el.style.top = `${pt.y}px`;
      }
    }
    onRemove() {
      this.host.remove();
    }
    setEntries(next: Array<{ el: HTMLElement; position: google.maps.LatLngLiteral }>) {
      this.host.replaceChildren(...next.map((n) => n.el));
      this.entries = next;
      this.draw();
    }
  }
  return new Overlay();
}

export default function ResultsMap({ listings, center, activeId, onSelect, onSearchArea, searchAsMove, onSearchAsMoveChange, onFailed }: Props) {
  const { api, failed } = useGoogleMapsApi();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const overlayRef = useRef<ReturnType<typeof createOverlay> | null>(null);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const pinEls = useRef<Map<string, HTMLElement>>(new Map());
  const programmatic = useRef(true);
  const skipFit = useRef(false);
  const [moved, setMoved] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locateNote, setLocateNote] = useState<string | null>(null);
  const searchAsMoveRef = useRef(searchAsMove);
  searchAsMoveRef.current = searchAsMove;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onSearchAreaRef = useRef(onSearchArea);
  onSearchAreaRef.current = onSearchArea;

  useEffect(() => {
    if (failed) onFailed?.();
  }, [failed, onFailed]);

  const items = useMemo<Item[]>(
    () =>
      listings
        .filter((l) => Number.isFinite(Number(l.latitude)) && Number.isFinite(Number(l.longitude)))
        .map((l) => ({
          id: l.id,
          price: Math.round(Number(l.pricePerDay) || 0),
          instant: l.instantBooking === true,
          title: l.title,
          position: { lat: Number(l.latitude), lng: Number(l.longitude) },
        })),
    [listings],
  );
  const itemsRef = useRef(items);
  itemsRef.current = items;

  const centerLat = center?.lat ?? null;
  const centerLng = center?.lng ?? null;

  const currentArea = (): MapArea | null => {
    const map = mapRef.current;
    const bounds = map?.getBounds();
    const c = map?.getCenter();
    if (!api || !map || !bounds || !c) return null;
    const ne = bounds.getNorthEast();
    const radiusKm = distanceKm(c.lat(), c.lng(), ne.lat(), ne.lng());
    return { latitude: c.lat(), longitude: c.lng(), radiusKm: Math.min(100, Math.max(1, Math.round(radiusKm))) };
  };

  // Build the map once.
  useEffect(() => {
    if (!api || !containerRef.current || mapRef.current) return;
    const map = new api.maps.Map(containerRef.current, {
      center: centerLat != null && centerLng != null ? { lat: centerLat, lng: centerLng } : { lat: 49.8951, lng: -97.1384 },
      zoom: 11,
      mapId: import.meta.env.VITE_GOOGLE_MAPS_ID || undefined,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
      clickableIcons: false,
      gestureHandling: gestureHandling(),
    });
    mapRef.current = map;
    overlayRef.current = createOverlay(api);
    overlayRef.current.setMap(map);
    circleRef.current = new api.maps.Circle({
      map,
      radius: APPROXIMATE_RADIUS_M,
      visible: false,
      clickable: false,
      strokeColor: '#3aafa9',
      strokeOpacity: 0.5,
      strokeWeight: 1.5,
      fillColor: '#3aafa9',
      fillOpacity: 0.12,
    });

    let timer: number | undefined;
    map.addListener('idle', () => {
      renderPins();
      if (programmatic.current) {
        programmatic.current = false;
        return;
      }
      setMoved(true);
      if (searchAsMoveRef.current) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => runAreaSearch(), 450);
      }
    });
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);

  function runAreaSearch() {
    const area = currentArea();
    if (!area) return;
    skipFit.current = true;
    // Failsafe: if the area search returns the same results (so the fit effect never runs), don't leave the flag set.
    window.setTimeout(() => {
      skipFit.current = false;
    }, 10_000);
    setMoved(false);
    onSearchAreaRef.current(area);
  }

  // Pins and clusters for the current zoom.
  function renderPins() {
    const map = mapRef.current;
    const overlay = overlayRef.current;
    if (!api || !map || !overlay) return;
    const proj = overlay.getProjection();
    const list = itemsRef.current;
    pinEls.current.clear();

    const groups: Array<{ members: Item[]; px: { x: number; y: number } }> = [];
    for (const item of list) {
      const pt = proj?.fromLatLngToContainerPixel(new api.core.LatLng(item.position)) ?? { x: 0, y: 0 };
      const hit = proj ? groups.find((g) => Math.hypot(g.px.x - pt.x, g.px.y - pt.y) < CLUSTER_PX) : undefined;
      if (hit) hit.members.push(item);
      else groups.push({ members: [item], px: { x: pt.x, y: pt.y } });
    }

    const showArea = (position: google.maps.LatLngLiteral | null) => {
      const circle = circleRef.current;
      if (!circle) return;
      if (position) {
        circle.setCenter(position);
        circle.setVisible(true);
      } else circle.setVisible(false);
    };

    const entries = groups.map(({ members }) => {
      const el = document.createElement('button');
      el.type = 'button';
      if (members.length === 1) {
        const m = members[0]!;
        el.className = 'rm-pin';
        el.dataset.id = m.id;
        el.textContent = `$${m.price}`;
        if (m.instant) el.classList.add('has-bolt');
        el.setAttribute('aria-label', `${m.title}, $${m.price} a day${m.instant ? ', instant book' : ''}`);
        el.addEventListener('click', () => onSelectRef.current(m.id));
        el.addEventListener('mouseenter', () => showArea(m.position));
        el.addEventListener('focus', () => showArea(m.position));
        el.addEventListener('mouseleave', () => showArea(null));
        el.addEventListener('blur', () => showArea(null));
        pinEls.current.set(m.id, el);
        return { el, position: m.position };
      }
      const lat = members.reduce((s, m) => s + m.position.lat, 0) / members.length;
      const lng = members.reduce((s, m) => s + m.position.lng, 0) / members.length;
      el.className = 'rm-cluster';
      el.textContent = String(members.length);
      el.setAttribute('aria-label', `${members.length} rides here. Zoom in.`);
      el.addEventListener('click', () => {
        const b = new api.core.LatLngBounds();
        members.forEach((m) => b.extend(m.position));
        programmatic.current = true;
        map.fitBounds(b, 80);
      });
      return { el, position: { lat, lng } };
    });
    overlay.setEntries(entries);
    applyActive();
  }

  function applyActive() {
    pinEls.current.forEach((el, id) => el.classList.toggle('is-hot', id === activeIdRef.current));
  }
  const activeIdRef = useRef(activeId);
  activeIdRef.current = activeId;

  // New results: redraw, and fit the map unless the guest just moved it themselves.
  useEffect(() => {
    const map = mapRef.current;
    if (!api || !map) return;
    renderPins();
    if (skipFit.current) {
      skipFit.current = false;
      return;
    }
    // Filter changes and new searches always fit, even if an earlier area search left the skip flag set.
    programmatic.current = true;
    if (items.length > 1) {
      const b = new api.core.LatLngBounds();
      items.forEach((i) => b.extend(i.position));
      map.fitBounds(b, FIT_PADDING);
      // Rides on one street would otherwise zoom to street level; keep it at neighbourhood scale.
      api.core.event.addListenerOnce(map, 'idle', () => {
        if ((map.getZoom() ?? 0) > MAX_FIT_ZOOM) {
          programmatic.current = true;
          map.setZoom(MAX_FIT_ZOOM);
        }
      });
    } else if (items.length === 1) {
      map.setCenter(items[0]!.position);
      map.setZoom(13);
    } else if (centerLat != null && centerLng != null) {
      map.setCenter({ lat: centerLat, lng: centerLng });
      map.setZoom(11);
    }
    setMoved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, items, centerLat, centerLng]);

  // Hover or select: highlight the pin, pan to it if it's off screen.
  useEffect(() => {
    applyActive();
    const map = mapRef.current;
    if (!map || !activeId) return;
    const item = items.find((i) => i.id === activeId);
    const bounds = map.getBounds();
    if (item && bounds && !bounds.contains(item.position)) {
      programmatic.current = true;
      if (reducedMotion()) map.setCenter(item.position);
      else map.panTo(item.position);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId]);

  const locate = () => {
    const map = mapRef.current;
    if (!map || !('geolocation' in navigator)) return;
    setLocating(true);
    setLocateNote(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        programmatic.current = true;
        map.setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        map.setZoom(13);
      },
      () => {
        setLocating(false);
        setLocateNote('Location is turned off for this site.');
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  };

  if (failed) {
    return (
      <div className="rm rm--failed" role="status">
        <b>The map didn’t load</b>
        <span>The rides are still listed on the left.</span>
      </div>
    );
  }

  return (
    <div className="rm">
      <div ref={containerRef} className="rm-canvas" aria-label="Map of rides" />
      <label className="rm-toggle ui-glass">
        <input type="checkbox" checked={searchAsMove} onChange={(e) => onSearchAsMoveChange(e.target.checked)} />
        <span>Search as I move the map</span>
      </label>
      {moved && !searchAsMove ? (
        <button type="button" className="rm-area ui-glass" onClick={runAreaSearch}>
          <SearchIcon size={16} />
          Search this area
        </button>
      ) : null}
      <button type="button" className="rm-locate ui-glass" aria-label="Show my location" onClick={locate} disabled={locating}>
        <LocateIcon size={20} />
      </button>
      {locateNote ? <p className="rm-note ui-glass" role="status">{locateNote}</p> : null}
    </div>
  );
}
