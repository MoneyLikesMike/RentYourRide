import { useEffect, useId, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent } from 'react';
import {
  placesAutocomplete,
  provinceCode,
  resolveBrowserCurrentLocation,
  formatLocationLabel,
  type PlacePrediction,
} from '../../api/maps';
import type { PlacesAutocompleteBias } from '../../api/placesAutocompleteParams';
import { loadRecentSearches, type RecentSearch } from '../../search/recentSearches';
import { newSessionToken, placeFromPrediction } from '../../search/resolvePrediction';
import type { SearchPlace } from '../../search/searchState';
import { HistoryIcon, LocateIcon, PinIcon, SpinnerIcon } from '../ui/icons';

type Props = {
  /** Text in the box. */
  text: string;
  onTextChange: (text: string) => void;
  onPick: (place: SearchPlace) => void;
  bias?: PlacesAutocompleteBias | null;
  placeholder?: string;
  /** Render the list in the flow (phone sheet) instead of floating under the field. */
  inline?: boolean;
  /** Bumped by the parent to close the list (a search was run). */
  closeToken?: number;
  autoFocus?: boolean;
  /** Offer recent searches (default). Off for street addresses. */
  showRecents?: boolean;
  /** "Use current location" fills the full street address instead of just the city. */
  preciseLocation?: boolean;
  onFocus?: () => void;
  /** The last place the guest picked. Escape or leaving the form puts this back over unpicked typing. */
  committed?: SearchPlace | null;
  onRestore?: (place: SearchPlace) => void;
  'aria-label'?: string;
};

type Row =
  | { kind: 'locate' }
  | { kind: 'prediction'; row: PlacePrediction }
  | { kind: 'recent'; row: RecentSearch };

/** Where dropdown: use current location, Places suggestions, then recent searches. ARIA combobox. */
export default function WhereField({
  text,
  onTextChange,
  onPick,
  bias = null,
  placeholder = 'City, airport or address',
  inline,
  closeToken = 0,
  autoFocus,
  showRecents = true,
  preciseLocation = false,
  onFocus,
  committed = null,
  onRestore,
  'aria-label': ariaLabel = 'Where',
}: Props) {
  const id = useId();
  const listId = `${id}-list`;
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const session = useRef(newSessionToken());
  const paused = useRef(false);
  const [open, setOpen] = useState(false);
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [recents, setRecents] = useState<RecentSearch[]>([]);
  const [active, setActive] = useState(-1);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);

  const close = () => {
    setOpen(false);
    setActive(-1);
  };

  // Put back the last picked place (Escape, or focus leaving the search form). Typed text that was never picked goes too.
  const restoreCommitted = () => {
    if (!committed || text.trim() === committed.label) return;
    paused.current = true;
    onTextChange(committed.label);
    onRestore?.(committed);
  };

  useEffect(() => {
    paused.current = true;
    close();
  }, [closeToken]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close();
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  // Suggestions, debounced. Typing un-pauses; picking pauses so the filled-in label doesn't reopen the list.
  useEffect(() => {
    const q = text.trim();
    if (paused.current || q.length < 2) {
      setPredictions([]);
      return;
    }
    const ctrl = new AbortController();
    const t = window.setTimeout(async () => {
      try {
        const rows = await placesAutocomplete(q, { sessionToken: session.current, bias, signal: ctrl.signal });
        if (ctrl.signal.aborted || paused.current) return;
        setPredictions(rows.slice(0, 5));
        setActive(-1);
      } catch {
        if (!ctrl.signal.aborted) setPredictions([]);
      }
    }, 250);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [text, bias?.latitude, bias?.longitude]);

  const rows: Row[] = useMemo(() => {
    const out: Row[] = [{ kind: 'locate' }];
    predictions.forEach((row) => out.push({ kind: 'prediction', row }));
    const q = text.trim().toLowerCase();
    (showRecents ? recents : [])
      .filter((r) => !q || r.label.toLowerCase().includes(q) || r.city.toLowerCase().includes(q))
      .forEach((row) => out.push({ kind: 'recent', row }));
    return out;
  }, [predictions, recents, text, showRecents]);

  const choose = async (row: Row) => {
    paused.current = true;
    close();
    if (row.kind === 'locate') {
      setLocating(true);
      setLocateError(null);
      try {
        const r = await resolveBrowserCurrentLocation();
        const label =
          preciseLocation && r.formatted?.trim()
            ? r.formatted.trim()
            : formatLocationLabel({
                city: r.city,
                region: r.region,
                formatted: r.formatted,
                fallback: r.city,
              });
        onTextChange(label);
        onPick({
          label,
          city: r.city,
          region: provinceCode(r.region || ''),
          latitude: r.latitude,
          longitude: r.longitude,
        });
      } catch (e) {
        setLocateError(
          e instanceof GeolocationPositionError && e.code === 1
            ? 'Location is turned off for this site. Type a city instead.'
            : 'We couldn’t find your location. Type a city instead.',
        );
        setOpen(true);
      } finally {
        setLocating(false);
      }
      return;
    }
    if (row.kind === 'recent') {
      onTextChange(row.row.label);
      onPick({ ...row.row });
      return;
    }
    onTextChange(row.row.description);
    const token = session.current;
    session.current = newSessionToken();
    const place = await placeFromPrediction(row.row, token);
    onTextChange(place.label);
    onPick(place);
  };

  // Leaving for something outside the search form restores the last pick. Moving to the rest of the form
  // (dates, Search) keeps what was typed, and submitting resolves it to the first suggestion.
  const onBlur = (e: FocusEvent<HTMLInputElement>) => {
    const next = e.relatedTarget as Node | null;
    if (next && inputRef.current?.closest('form')?.contains(next)) return;
    restoreCommitted();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (open) {
        e.preventDefault();
        e.stopPropagation();
        close();
      }
      restoreCommitted();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setRecents(loadRecentSearches());
        setOpen(true);
        return;
      }
      setActive((i) => {
        const n = rows.length;
        if (e.key === 'ArrowDown') return i < 0 ? 0 : (i + 1) % n;
        return i <= 0 ? n - 1 : i - 1;
      });
      return;
    }
    if (e.key === 'Enter' && open && active >= 0 && rows[active]) {
      e.preventDefault();
      void choose(rows[active]!);
    }
  };

  const showList = open || (inline && rows.length > 0 && open);
  const activeId = showList && active >= 0 ? `${id}-opt-${active}` : undefined;

  return (
    <div className="sb-where" ref={wrapRef}>
      <input
        ref={inputRef}
        className="sb-where__input"
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={activeId}
        autoComplete="off"
        spellCheck={false}
        placeholder={placeholder}
        value={text}
        onChange={(e) => {
          paused.current = false;
          onTextChange(e.target.value);
          setRecents(loadRecentSearches());
          setOpen(true);
        }}
        onFocus={() => {
          setRecents(loadRecentSearches());
          paused.current = text.trim().length >= 2 ? paused.current : false;
          setOpen(true);
          onFocus?.();
        }}
        onKeyDown={onKeyDown}
        onBlur={onBlur}
      />
      {showList ? (
        <ul id={listId} role="listbox" className={inline ? 'sb-list sb-list--inline' : 'sb-list'} aria-label="Places">
          {rows.map((row, i) => {
            const isActive = i === active;
            const common = {
              id: `${id}-opt-${i}`,
              role: 'option' as const,
              'aria-selected': isActive,
              className: `sb-opt${isActive ? ' is-active' : ''}`,
              onMouseEnter: () => setActive(i),
              onMouseDown: (e: React.MouseEvent) => e.preventDefault(),
              onClick: () => void choose(row),
            };
            if (row.kind === 'locate') {
              return (
                <li key="locate" {...common}>
                  <span className="sb-opt__icon sb-opt__icon--accent">
                    {locating ? <SpinnerIcon size={18} /> : <LocateIcon size={18} />}
                  </span>
                  <span className="sb-opt__text">
                    <b className="sb-opt__main sb-opt__main--accent">Use current location</b>
                    {locateError ? <span className="sb-opt__sub sb-opt__sub--error">{locateError}</span> : null}
                  </span>
                </li>
              );
            }
            const first = rows.findIndex((r) => r.kind === row.kind) === i;
            const heading =
              row.kind === 'prediction' ? 'Suggestions' : row.kind === 'recent' ? 'Recent searches' : null;
            const label =
              row.kind === 'prediction'
                ? (row.row.structured_formatting?.main_text ?? row.row.description)
                : row.row.label;
            const sub =
              row.kind === 'prediction' ? (row.row.structured_formatting?.secondary_text ?? '') : '';
            return (
              <li key={`${row.kind}-${i}`} role="presentation" className="sb-group">
                {first && heading ? <p className="sb-group__label">{heading}</p> : null}
                <div {...common}>
                  <span className="sb-opt__icon">
                    {row.kind === 'recent' ? <HistoryIcon size={18} /> : <PinIcon size={18} />}
                  </span>
                  <span className="sb-opt__text">
                    <b className="sb-opt__main">{label}</b>
                    {sub ? <span className="sb-opt__sub">{sub}</span> : null}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
