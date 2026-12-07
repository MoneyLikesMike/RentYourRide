import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery';
import { saveRecentSearch } from '../../search/recentSearches';
import type { SearchPlace } from '../../search/searchState';
import Button from '../ui/Button';
import Dialog from '../ui/Dialog';
import { SearchIcon } from '../ui/icons';
import { firstPlaceFor, PRAIRIE_BIAS } from '../../search/resolvePrediction';
import DatesPicker, { formatDayTime, formatRangeShort, type DateRangeMs } from './DatesPicker';
import WhereField from './WhereField';

export type SearchBarValue = {
  place: SearchPlace;
  start: number | null;
  end: number | null;
};

type Props = {
  /** What the bar starts with and re-syncs to (the URL on the search page). */
  initial: SearchBarValue;
  onSubmit: (value: SearchBarValue) => void;
  /** 'hero' = glass capsule with a labelled button (homepage). 'compact' = header bar with a round button. */
  variant?: 'hero' | 'compact';
  /** Fires when a place is chosen, before any dates (the search page can apply it right away). */
  onPlacePicked?: (value: SearchBarValue) => void;
};

export default function SearchBar({ initial, onSubmit, variant = 'hero', onPlacePicked }: Props) {
  const phone = useMediaQuery(PHONE_QUERY);
  const [text, setText] = useState(initial.place.label);
  const [place, setPlace] = useState<SearchPlace | null>(initial.place.city || initial.place.latitude != null ? initial.place : null);
  const [start, setStart] = useState<number | null>(initial.start);
  const [end, setEnd] = useState<number | null>(initial.end);
  const [datesOpen, setDatesOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [step, setStep] = useState<'where' | 'dates'>('where');
  const [closeToken, setCloseToken] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  // The last place the guest picked. Typing clears `place`, so Escape / leaving the form restores from here.
  const [committed, setCommitted] = useState<SearchPlace | null>(initial.place.city || initial.place.latitude != null ? initial.place : null);
  const wrapRef = useRef<HTMLFormElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const openedFrom = useRef<HTMLElement | null>(null);

  // Follow the URL when it changes underneath (back button, "Change dates", …).
  useEffect(() => {
    setText(initial.place.label);
    const fromUrl = initial.place.city || initial.place.latitude != null ? initial.place : null;
    setPlace(fromUrl);
    setCommitted(fromUrl);
    setStart(initial.start);
    setEnd(initial.end);
  }, [initial.place.label, initial.place.city, initial.place.latitude, initial.place.longitude, initial.start, initial.end]);

  // "Change dates" in an empty result asks the bar to open its date pop-up.
  useEffect(() => {
    const open = () => {
      if (phone) {
        setStep('dates');
        setSheetOpen(true);
      } else setDatesOpen(true);
    };
    window.addEventListener('ryr:open-dates', open);
    return () => window.removeEventListener('ryr:open-dates', open);
  }, [phone]);

  useEffect(() => {
    if (!datesOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setDatesOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDatesOpen(false);
        openedFrom.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [datesOpen]);

  // Keyboard users land inside the pop-up when it opens.
  useEffect(() => {
    if (datesOpen) popRef.current?.focus();
  }, [datesOpen]);

  // Runs `then` with a place. Typed text with no pick uses its top suggestion; with none, the guest is asked to pick.
  const withPlace = async (then: (p: SearchPlace) => void) => {
    if (place && (place.city || place.latitude != null)) {
      then(place);
      return;
    }
    const q = text.trim();
    if (!q) {
      setError('Enter a city, airport or address to search.');
      return;
    }
    setError(null);
    setResolving(true);
    const p = await firstPlaceFor(q);
    setResolving(false);
    if (!p) {
      setDatesOpen(false);
      setError('Pick a place from the list.');
      wrapRef.current?.querySelector<HTMLInputElement>('.sb-where__input')?.focus();
      return;
    }
    setText(p.label);
    setPlace(p);
    setCommitted(p);
    then(p);
  };

  const run = (nextStart: number | null, nextEnd: number | null) => {
    void withPlace((p) => {
      setError(null);
      setCloseToken((n) => n + 1);
      setDatesOpen(false);
      setSheetOpen(false);
      saveRecentSearch({ label: p.label, city: p.city, region: p.region, latitude: p.latitude, longitude: p.longitude });
      onSubmit({ place: p, start: nextStart, end: nextEnd });
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    run(start, end);
  };

  const picked = (p: SearchPlace) => {
    setPlace(p);
    setCommitted(p);
    setError(null);
    onPlacePicked?.({ place: p, start, end });
    if (phone) setStep('dates');
  };

  const restored = (p: SearchPlace) => {
    setPlace(p);
    setError(null);
  };

  const applyDates = (range: DateRangeMs) => {
    setStart(range.start);
    setEnd(range.end);
    run(range.start, range.end);
  };

  const clearDates = () => {
    setStart(null);
    setEnd(null);
  };

  const dateLabel = (ms: number | null) => (ms == null ? 'Add date' : formatDayTime(ms).replace(/ · .*/, ''));
  const summary = formatRangeShort(start, end);

  const picker = (
    <DatesPicker
      start={start}
      end={end}
      onApply={applyDates}
      onClear={clearDates}
      note="Times are in 30-minute steps. You’ll see the host’s hours once you pick a ride."
    />
  );

  if (phone) {
    return (
      <div className={`sb-phone sb-phone--${variant}`}>
        <button type="button" className="sb-pill ui-glass" onClick={() => { setStep(place ? 'dates' : 'where'); setSheetOpen(true); }}>
          <SearchIcon size={20} />
          <span className="sb-pill__text">
            <b>{place?.city || text || 'Where to?'}</b>
            <span>{summary || 'Add dates'}</span>
          </span>
        </button>
        {error ? <p className="sb-error" role="alert">{error}</p> : null}
        <Dialog open={sheetOpen} onClose={() => setSheetOpen(false)} title={step === 'where' ? 'Where to?' : 'When?'}>
          <div className="sb-sheet">
            {step === 'where' ? (
              <WhereField
                text={text}
                onTextChange={(t) => { setText(t); setPlace(null); }}
                onPick={picked}
                inline
                autoFocus
                closeToken={closeToken}
                committed={committed}
                onRestore={restored}
              />
            ) : (
              <>
                <button type="button" className="sb-sheet__where" onClick={() => setStep('where')}>
                  <span>Where</span>
                  <b>{place?.label || text}</b>
                </button>
                {picker}
                <Button variant="ghost" full onClick={() => run(null, null)}>
                  Search without dates
                </Button>
              </>
            )}
          </div>
        </Dialog>
      </div>
    );
  }

  return (
    <form ref={wrapRef} className={`sb sb--${variant} ui-glass`} role="search" aria-label="Search rides" onSubmit={submit} noValidate>
      <div className="sb-field sb-field--where">
        <span className="sb-field__cap">Where</span>
        <WhereField
          text={text}
          onTextChange={(t) => {
            setText(t);
            setPlace(null);
          }}
          onPick={picked}
          closeToken={closeToken}
          bias={PRAIRIE_BIAS}
          committed={committed}
          onRestore={restored}
        />
      </div>
      <button type="button" className="sb-field sb-field--when" aria-haspopup="dialog" aria-expanded={datesOpen} onClick={(e) => {
        openedFrom.current = e.currentTarget;
        setDatesOpen((v) => !v);
      }}>
        <span className="sb-field__cap">Start</span>
        <span className={start == null ? 'sb-field__value is-empty' : 'sb-field__value'}>{dateLabel(start)}</span>
      </button>
      <button type="button" className="sb-field sb-field--when" aria-haspopup="dialog" aria-expanded={datesOpen} onClick={(e) => {
        openedFrom.current = e.currentTarget;
        setDatesOpen((v) => !v);
      }}>
        <span className="sb-field__cap">End</span>
        <span className={end == null ? 'sb-field__value is-empty' : 'sb-field__value'}>{dateLabel(end)}</span>
      </button>
      {variant === 'hero' ? (
        <button type="submit" className="sb-go sb-go--label" aria-busy={resolving || undefined} disabled={resolving}>
          <SearchIcon size={20} />
          Search
        </button>
      ) : (
        <button type="submit" className="sb-go" aria-label="Search rides" aria-busy={resolving || undefined} disabled={resolving}>
          <SearchIcon size={20} />
        </button>
      )}
      {datesOpen ? (
        <div ref={popRef} tabIndex={-1} className="sb-pop" role="dialog" aria-label="Choose dates">
          {picker}
        </div>
      ) : null}
      {error ? <p className="sb-error" role="alert">{error}</p> : null}
    </form>
  );
}
