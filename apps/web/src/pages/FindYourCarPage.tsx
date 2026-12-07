import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { addFavorite, listFavorites, removeFavorite } from '../api/favorites';
import { listingPhotoUrl } from '../api/listings';
import { withAuthBackground } from '../auth/authModal';
import { useAuth } from '../auth/AuthContext';
import FiltersDrawer from '../components/search/FiltersDrawer';
import ResultsMap, { type MapArea } from '../components/search/ResultsMap';
import SearchBar, { type SearchBarValue } from '../components/search/SearchBar';
import { CityNotServed, NoResults, ResultsSkeleton } from '../components/search/SearchStates';
import { formatRangeShort } from '../components/search/DatesPicker';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import Button from '../components/ui/Button';
import Chip from '../components/ui/Chip';
import ListingCard from '../components/ui/ListingCard';
import PageShell from '../components/ui/PageShell';
import { BoltIcon, ListIcon, MapIcon, SlidersIcon, TruckIcon } from '../components/ui/icons';
import { useMediaQuery } from '../hooks/useMediaQuery';
import {
  VEHICLE_GROUPS,
  distanceFrom,
  facetCounts,
  filterListings,
  sortListings,
  vehicleGroupOf,
  type FilterContext,
  type SearchListing,
} from '../search/filters';
import {
  EMPTY_FILTERS,
  buildSearchParams,
  countActiveFilters,
  parseSearchParams,
  type SearchState,
} from '../search/searchState';
import { useListingSearch } from '../search/useListingSearch';
import { DEFAULT_MARKET, resolveLocalOrigin } from '../utils/searchLocation';
import type { SearchNavState } from '../types/search';
import { trackEvent } from '../utils/analytics';
import { rememberPendingFavorite, takePendingFavorite } from '../utils/pendingFavorite';
import {
  formatCadDollars,
  formatDistanceKm,
  formatListingTrustLine,
  getListingTripSubtotal,
  getTripBillingDays,
  isNewHostListing,
} from '../utils/listingCardMeta';
import { rideName } from '../utils/rideName';
import { useCrispAvoidBottomBar } from '../components/CrispChat';

const WIDE_MAP_QUERY = '(min-width: 1024px)';

function legacyStateToSearch(state: SearchNavState | null): SearchState | null {
  if (!state?.location) return null;
  const start = state.dates?.start ? Date.parse(state.dates.start) : NaN;
  const end = state.dates?.end ? Date.parse(state.dates.end) : NaN;
  const types = (state.vehicleType ?? [])
    .map((t) => VEHICLE_GROUPS.find((g) => g.match(t.toLowerCase()))?.value)
    .filter((v): v is string => Boolean(v));
  return {
    place: {
      label: state.location.query || state.location.city,
      city: state.location.city,
      region: '',
      latitude: state.location.latitude ?? null,
      longitude: state.location.longitude ?? null,
    },
    start: Number.isFinite(start) ? start : null,
    end: Number.isFinite(end) && end > start ? end : null,
    filters: { ...EMPTY_FILTERS, types },
  };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export default function FindYourCarPage() {
  useCrispAvoidBottomBar();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const wideMap = useMediaQuery(WIDE_MAP_QUERY);

  const search = useMemo(() => parseSearchParams(location.search), [location.search]);
  const { place, start, end, filters } = search;

  // Links from before this redesign pass router state; move it into the URL once.
  // A bare /find-your-car (the "See all" links) starts near the guest: their location if the
  // browser already allows it, otherwise the default market. Nothing is asked of the browser here.
  const [startingPlace, setStartingPlace] = useState(false);
  useEffect(() => {
    if (place.city || place.latitude != null) return;
    const legacy = legacyStateToSearch(location.state as SearchNavState | null);
    if (legacy) {
      navigate(`/find-your-car${buildSearchParams(legacy)}`, { replace: true });
      return;
    }
    let cancelled = false;
    setStartingPlace(true);
    (async () => {
      let granted = false;
      try {
        granted = (await navigator.permissions?.query({ name: 'geolocation' }))?.state === 'granted';
      } catch {
        granted = false;
      }
      const near = granted
        ? await resolveLocalOrigin()
        : { source: 'default' as const, origin: { latitude: DEFAULT_MARKET.latitude, longitude: DEFAULT_MARKET.longitude }, city: DEFAULT_MARKET.city, query: DEFAULT_MARKET.query };
      if (cancelled) return;
      const next: SearchState = {
        ...search,
        place: {
          label: near.query,
          city: near.city,
          region: near.source === 'default' ? 'MB' : '',
          latitude: near.origin.latitude,
          longitude: near.origin.longitude,
        },
      };
      setStartingPlace(false);
      navigate(`/find-your-car${buildSearchParams(next)}`, { replace: true });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.city, place.latitude]);

  const { rows, status, error, resolved, placeHasRides, reload } = useListingSearch(search);
  const origin = useMemo(
    () => (resolved.latitude != null && resolved.longitude != null ? { latitude: resolved.latitude, longitude: resolved.longitude } : null),
    [resolved.latitude, resolved.longitude],
  );
  const ctx: FilterContext = useMemo(() => ({ origin, province: resolved.province }), [origin, resolved.province]);

  const filtered = useMemo(() => sortListings(filterListings(rows, filters, ctx), filters.sort, origin), [rows, filters, ctx, origin]);
  const facets = useMemo(() => facetCounts(rows, filters, ctx), [rows, filters, ctx]);
  const activeCount = countActiveFilters(filters);

  const go = useCallback(
    (next: SearchState, replace = false) => {
      navigate(`/find-your-car${buildSearchParams(next)}`, { replace });
    },
    [navigate],
  );
  const setFilters = (next: typeof filters) => go({ ...search, filters: next }, true);

  const where = place.city || place.label || 'this area';
  const days = start != null && end != null ? getTripBillingDays(start, end) : 0;
  const startDate = start != null ? new Date(start) : null;
  const endDate = end != null ? new Date(end) : null;

  /* ---- favourites ---- */
  const [favs, setFavs] = useState<Set<string>>(new Set());
  const [favBusy, setFavBusy] = useState<string | null>(null);
  useEffect(() => {
    if (!isAuthenticated) {
      setFavs(new Set());
      return;
    }
    let cancelled = false;
    (async () => {
      const pending = takePendingFavorite();
      if (pending) {
        try {
          await addFavorite(pending);
        } catch {
          /* they can tap the heart again */
        }
      }
      try {
        const list = await listFavorites();
        if (!cancelled) setFavs(new Set(list.map((r) => String(r.id))));
      } catch {
        if (!cancelled) setFavs(new Set());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  const toggleFavourite = async (listing: SearchListing) => {
    const id = String(listing.id);
    if (!isAuthenticated) {
      rememberPendingFavorite(id);
      navigate('/login', {
        state: withAuthBackground(location, {
          from: `${location.pathname}${location.search}`,
          prompt: 'Create an account to book',
        }),
      });
      return;
    }
    if (favBusy === id) return;
    const was = favs.has(id);
    setFavBusy(id);
    setFavs((prev) => {
      const next = new Set(prev);
      if (was) next.delete(id);
      else next.add(id);
      return next;
    });
    try {
      if (was) await removeFavorite(id);
      else await addFavorite(id);
    } catch {
      setFavs((prev) => {
        const next = new Set(prev);
        if (was) next.add(id);
        else next.delete(id);
        return next;
      });
    } finally {
      setFavBusy(null);
    }
  };

  /* ---- map and list linking ---- */
  const [activeId, setActiveId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchAsMove, setSearchAsMove] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [view, setView] = useState<'list' | 'map'>('list');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const onSelectPin = (id: string) => {
    setSelectedId(id);
    setActiveId(id);
    if (wideMap) {
      const el = document.getElementById(`ride-${id}`);
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      el?.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    }
  };

  const onSearchArea = (area: MapArea) => {
    go(
      {
        ...search,
        place: { label: 'Map area', city: '', region: resolved.province, latitude: area.latitude, longitude: area.longitude },
        filters: { ...filters, distance: area.radiusKm <= 50 ? '50' : '100' },
      },
      true,
    );
  };

  /* ---- search bar ---- */
  const submitBar = (value: SearchBarValue) => {
    setSelectedId(null);
    go({ ...search, place: value.place, start: value.start, end: value.end });
  };

  const openDates = () => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    window.dispatchEvent(new Event('ryr:open-dates'));
  };

  const focusWhere = () => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    document.querySelector<HTMLInputElement>('.sb-where__input')?.focus();
  };

  /* ---- analytics ---- */
  const searchKey = `${place.city}|${place.latitude}|${place.longitude}|${start}|${end}`;
  const sentKey = useRef('');
  useEffect(() => {
    if (status !== 'ok' || sentKey.current === searchKey) return;
    sentKey.current = searchKey;
    trackEvent('search', { search_term: place.city || 'map area', days, filter_count: activeCount });
  }, [status, searchKey, place.city, days, activeCount]);

  /* ---- quick chips ---- */
  const topType = useMemo(() => {
    const counts = new Map<string, number>();
    rows.forEach((l) => {
      const g = vehicleGroupOf(l);
      if (g) counts.set(g, (counts.get(g) ?? 0) + 1);
    });
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? VEHICLE_GROUPS.find((g) => g.value === top[0]) ?? null : null;
  }, [rows]);
  const underPrice = useMemo(() => {
    const prices = rows.map((r) => Number(r.pricePerDay) || 0).filter((p) => p > 0);
    return prices.length >= 3 ? Math.ceil(median(prices) / 5) * 5 : null;
  }, [rows]);

  const typeOn = topType ? filters.types.includes(topType.value) : false;

  const cityNotServed = status === 'ok' && rows.length === 0 && placeHasRides === false && Boolean(place.city);
  const nothingMatches = status === 'ok' && filtered.length === 0 && !cityNotServed && (rows.length > 0 || placeHasRides === true || placeHasRides === null);

  const selected = selectedId ? filtered.find((l) => l.id === selectedId) ?? null : null;

  const itemState = () => ({
    dates: start != null && end != null ? { start: new Date(start).toISOString(), end: new Date(end).toISOString() } : undefined,
    backTo: `${location.pathname}${location.search}`,
  });
  const itemHref = (l: SearchListing) => {
    const q = start != null && end != null ? `?start=${start}&end=${end}` : '';
    return `/find-your-car/${l.id}${q}`;
  };

  const renderCard = (l: SearchListing) => {
    const total = getListingTripSubtotal(l, startDate, endDate);
    const km = formatDistanceKm(distanceFrom(l, origin));
    const group = vehicleGroupOf(l);
    const type = group ? VEHICLE_GROUPS.find((g) => g.value === group)?.label : null;
    const meta = [type, km, total ? `${formatCadDollars(total.total)} total` : null].filter(Boolean).join(' · ');
    const isNew = isNewHostListing(l);
    return (
      <ListingCard
        key={l.id}
        id={`ride-${l.id}`}
        href={itemHref(l)}
        linkState={itemState()}
        imageUrl={listingPhotoUrl(l)}
        title={rideName(l)}
        sub={isNew ? 'New host' : formatListingTrustLine(l)}
        meta={meta}
        price={`$${Math.round(Number(l.pricePerDay) || 0)}`}
        priceSuffix="/day"
        instantBook={l.instantBooking === true}
        isNew={false}
        active={activeId === l.id}
        favourite={favs.has(String(l.id))}
        onToggleFavourite={() => void toggleFavourite(l)}
        onHover={(on) => setActiveId(on ? l.id : selectedId)}
        className="fb-card"
      />
    );
  };

  const showMap = wideMap || view === 'map';
  const showList = wideMap || view === 'list';
  const tripsLine = start != null && end != null ? `${formatRangeShort(start, end)} · prices include all fees` : 'Add dates to see trip totals · prices include all fees';

  const title = place.city ? `Car Rentals in ${place.city} | Rent Your Ride` : 'Find Your Ride | Rent Your Ride Car Rentals';

  return (
    <PageShell width="bleed">
      <PageMeta
        title={title}
        description={
          place.city
            ? `Rent cars, vans, and SUVs from local hosts in ${place.city}. Compare daily prices and book your ride on Rent Your Ride.`
            : 'Search Rent Your Ride listings near you — rent cars, vans, and SUVs from local hosts across Canada.'
        }
        canonical={place.city ? `${SITE_ORIGIN}/find-your-car?city=${encodeURIComponent(place.city)}` : `${SITE_ORIGIN}/find-your-car`}
        jsonLd={breadcrumbLd([{ name: 'Find Your Ride', path: '/find-your-car' }])}
      />
      <div className="fb-page">
        <div className="fb-bar">
          <SearchBar variant="compact" initial={{ place, start, end }} onSubmit={submitBar} />
        </div>

        {status === 'needs-location' && startingPlace ? (
          <div className="fb-split fb-split--nomap">
            <div className="fb-list">
              <ResultsSkeleton />
            </div>
          </div>
        ) : status === 'needs-location' ? (
          <section className="fb-state">
            <h1 className="fb-state__title">Where do you want a ride?</h1>
            <p className="fb-state__text">Enter a city, airport or address above to see rides nearby.</p>
          </section>
        ) : cityNotServed ? (
          <CityNotServed
            city={place.city}
            province={resolved.province}
            onListRide={() =>
              navigate(isAuthenticated ? '/profile/list-your-ride' : '/login', {
                state: isAuthenticated ? undefined : withAuthBackground(location, { from: '/profile/list-your-ride' }),
              })
            }
            onSearchAnother={focusWhere}
          />
        ) : (
          <>
            <div className="fb-head">
              <div className="fb-head__text">
                <h1 className="fb-head__title">
                  {status === 'loading' && rows.length === 0 ? `Rides in ${where}` : `${filtered.length} ${filtered.length === 1 ? 'ride' : 'rides'} in ${where}`}
                </h1>
                <p className="fb-head__sub">{tripsLine}</p>
              </div>
              <div className="fb-chips" role="group" aria-label="Quick filters">
                <Chip selected={filters.instant} disabled={facets.instant === 0 && !filters.instant} icon={<BoltIcon size={16} />} onClick={() => setFilters({ ...filters, instant: !filters.instant })}>
                  Instant book
                </Chip>
                <Chip selected={filters.delivery} disabled={facets.delivery === 0 && !filters.delivery} icon={<TruckIcon size={16} />} onClick={() => setFilters({ ...filters, delivery: !filters.delivery })}>
                  Delivery
                </Chip>
                {topType ? (
                  <Chip
                    selected={typeOn}
                    onClick={() => setFilters({ ...filters, types: typeOn ? filters.types.filter((t) => t !== topType.value) : [...filters.types, topType.value] })}
                  >
                    {topType.label}
                  </Chip>
                ) : null}
                {underPrice ? (
                  <Chip selected={filters.priceMax === underPrice} onClick={() => setFilters({ ...filters, priceMax: filters.priceMax === underPrice ? null : underPrice })}>
                    Under ${underPrice}
                  </Chip>
                ) : null}
                <button type="button" className="fb-filters-btn" onClick={() => setFiltersOpen(true)} aria-haspopup="dialog">
                  <SlidersIcon size={16} />
                  Filters
                  {activeCount > 0 ? <span className="fb-filters-btn__badge" aria-label={`${activeCount} on`}>{activeCount}</span> : null}
                </button>
              </div>
            </div>

            {status === 'error' ? (
              <section className="fb-state" role="alert">
                <h2 className="fb-state__title">We couldn’t load rides</h2>
                <p className="fb-state__text">{error ?? 'Something went wrong.'}</p>
                <div className="fb-state__actions">
                  <Button onClick={reload}>Try again</Button>
                </div>
              </section>
            ) : (
              <div className={`fb-split${mapFailed ? ' fb-split--nomap' : ''}`}>
                {showList ? (
                  <div className="fb-list">
                    {status === 'loading' && rows.length === 0 ? (
                      <ResultsSkeleton />
                    ) : nothingMatches ? (
                      <NoResults
                        canClear={activeCount > 0}
                        onClear={() => setFilters({ ...EMPTY_FILTERS })}
                        onChangeDates={openDates}
                      />
                    ) : (
                      <div className={`fb-grid${status === 'loading' ? ' is-stale' : ''}`} aria-busy={status === 'loading'}>
                        {filtered.map(renderCard)}
                      </div>
                    )}
                  </div>
                ) : null}
                {showMap && !mapFailed ? (
                  <div className="fb-map">
                    <ResultsMap
                      listings={filtered}
                      center={origin ? { lat: origin.latitude, lng: origin.longitude } : null}
                      activeId={activeId}
                      onSelect={onSelectPin}
                      onSearchArea={onSearchArea}
                      searchAsMove={searchAsMove}
                      onSearchAsMoveChange={setSearchAsMove}
                      onFailed={() => setMapFailed(true)}
                    />
                    {!wideMap && selected ? (
                      <div className="fb-peek">{renderCard(selected)}</div>
                    ) : null}
                  </div>
                ) : null}
                {mapFailed && wideMap ? (
                  <div className="fb-map">
                    <div className="rm rm--failed" role="status">
                      <b>The map didn’t load</b>
                      <span>The rides are still listed on the left.</span>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {!wideMap && !mapFailed && status !== 'error' ? (
              <button type="button" className="fb-viewtoggle" onClick={() => setView((v) => (v === 'list' ? 'map' : 'list'))}>
                {view === 'list' ? <MapIcon size={18} /> : <ListIcon size={18} />}
                {view === 'list' ? 'Map' : 'List'}
              </button>
            ) : null}
          </>
        )}
      </div>

      <FiltersDrawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        filters={filters}
        onChange={setFilters}
        rows={rows}
        ctx={ctx}
        placeLabel={place.label || place.city}
      />
    </PageShell>
  );
}
