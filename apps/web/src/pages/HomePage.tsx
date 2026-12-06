import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { rideName } from '../utils/rideName';
import { listingPhotoUrl } from '../api/listings';
import type { ParsedPlace } from '../api/maps';
import { withAuthBackground } from '../auth/authModal';
import { useAuth } from '../auth/AuthContext';
import DiscoveryStrips from '../components/home/DiscoveryStrips';
import HeroCanvas from '../components/home/HeroCanvas';
import { Coverage, Reviews, SplitCards } from '../components/home/Sections';
import { GuestShowcase, HostShowcase } from '../components/home/Showcases';
import { useHomeListings } from '../components/home/useHomeListings';
import PageMeta, { HOME_SEO } from '../components/PageMeta';
import PlacesAutocomplete from '../components/PlacesAutocomplete';
import SearchTimePicker, { snapSearchTime } from '../components/SearchTimePicker';
import Dialog from '../components/ui/Dialog';
import PageShell from '../components/ui/PageShell';
import SiteHeader from '../components/ui/SiteHeader';
import { SearchIcon } from '../components/ui/icons';
import type { SearchNavState } from '../types/search';
import {
  END_SHIFTED_AFTER_START_MESSAGE,
  ensureEndAfterStart,
  nextValidTripStart,
  todayDateInput,
  toDateInputValue,
  toTimeInputValue,
  tripDatesErrorMessage,
  validateTripDates,
} from '../utils/tripDates';

function toDateInput(d: Date): string {
  return toDateInputValue(d);
}

function toTimeInput(d: Date): string {
  return toTimeInputValue(d);
}

function combineLocal(dateStr: string, timeStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1, hh ?? 0, mm ?? 0, 0, 0);
}

/** "Dec 7" style label for the date input value (yyyy-mm-dd). */
function formatShortDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return 'Add date';
  return new Date(y, m - 1, d).toLocaleDateString('en-CA', {
    month: 'short',
    day: 'numeric',
  });
}

function DateField({
  value,
  onChange,
  min,
  'aria-label': ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  'aria-label': string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      el.showPicker?.();
    } catch {
      el.focus();
      el.click();
    }
  };

  return (
    <label className="hm-date" onClick={openPicker}>
      <span className="hm-date__value">{formatShortDate(value)}</span>
      <span className="hm-date__chevron" aria-hidden />
      <input
        ref={inputRef}
        type="date"
        className="hm-date__input"
        value={value}
        min={min}
        onChange={(e) => onChange(e.target.value)}
        aria-label={ariaLabel}
      />
    </label>
  );
}

function defaultStart(): Date {
  return nextValidTripStart();
}

function defaultEnd(start: Date): Date {
  const d = new Date(start);
  d.setDate(d.getDate() + 1);
  return d;
}

export default function HomePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();
  const initialStart = useMemo(() => defaultStart(), []);
  const initialEnd = useMemo(() => defaultEnd(initialStart), [initialStart]);

  const [addressText, setAddressText] = useState('');
  const [place, setPlace] = useState<ParsedPlace | null>(null);
  const [placesListClosedToken, setPlacesListClosedToken] = useState(0);
  const [startDate, setStartDate] = useState(() => toDateInput(initialStart));
  const [startTime, setStartTime] = useState(() =>
    snapSearchTime(toTimeInput(initialStart)),
  );
  const [endDate, setEndDate] = useState(() => toDateInput(initialEnd));
  const [endTime, setEndTime] = useState(() =>
    snapSearchTime(toTimeInput(initialEnd)),
  );
  const [error, setError] = useState<string | null>(null);
  const [howVideo, setHowVideo] = useState<'renting' | 'listing' | null>(null);

  const syncEndAfterStart = (
    nextStartDate: string,
    nextStartTime: string,
    nextEndDate: string,
    nextEndTime: string,
  ) => {
    const start = combineLocal(nextStartDate, nextStartTime);
    const end = combineLocal(nextEndDate, nextEndTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return;
    const fixed = ensureEndAfterStart(start, end);
    if (fixed.shifted) {
      setEndDate(toDateInput(fixed.end));
      setEndTime(snapSearchTime(toTimeInput(fixed.end)));
      setError(END_SHIFTED_AFTER_START_MESSAGE);
    } else {
      setError(null);
    }
  };

  const onStartDateChange = (value: string) => {
    setStartDate(value);
    syncEndAfterStart(value, startTime, endDate, endTime);
  };

  const onStartTimeChange = (value: string) => {
    setStartTime(value);
    syncEndAfterStart(startDate, value, endDate, endTime);
  };

  const onEndDateChange = (value: string) => {
    setEndDate(value);
    syncEndAfterStart(startDate, startTime, value, endTime);
  };

  const onEndTimeChange = (value: string) => {
    setEndTime(value);
    syncEndAfterStart(startDate, startTime, endDate, value);
  };

  useEffect(() => {
    const state = location.state as { openHowItWorks?: boolean } | null;
    if (state?.openHowItWorks) {
      setHowVideo('renting');
      navigate(location.pathname, { replace: true, state: {} });
    }
  }, [location.pathname, location.state, navigate]);

  useEffect(() => {
    const onOpen = () => setHowVideo('renting');
    window.addEventListener('ryr:how-it-works', onOpen);
    return () => window.removeEventListener('ryr:how-it-works', onOpen);
  }, []);

  const buildNavState = (vehicleType?: string[]): SearchNavState | null => {
    const city =
      place?.city?.trim() ||
      addressText.split(',')[0]?.trim() ||
      addressText.trim();

    const start = combineLocal(startDate, startTime);
    const end = combineLocal(endDate, endTime);

    const issue = validateTripDates(start, end);
    if (issue) {
      setError(tripDatesErrorMessage(issue));
      return null;
    }

    return {
      location: {
        query: place?.query || addressText.trim() || city,
        city: city || 'Winnipeg',
        country: place?.country,
        latitude: place?.latitude ?? null,
        longitude: place?.longitude ?? null,
      },
      dates: {
        start: start.toISOString(),
        end: end.toISOString(),
      },
      vehicleType,
    };
  };

  const goSearch = (vehicleType?: string[]) => {
    setError(null);
    setPlacesListClosedToken((n) => n + 1);
    const city =
      place?.city?.trim() ||
      addressText.split(',')[0]?.trim() ||
      addressText.trim();

    if (!city && !vehicleType) {
      setError('Enter a city, airport, or address to search.');
      return;
    }

    const state = buildNavState(vehicleType ? [...vehicleType] : undefined);
    if (!state) return;
    navigate('/find-your-car', { state });
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    goSearch();
  };

  /** Carries whatever they've typed over to the search page, filters open. */
  const goAdvancedSearch = () => {
    setError(null);
    const state = buildNavState();
    if (!state) return;
    navigate('/find-your-car', { state: { ...state, openFilters: true } });
  };

  const onPlaceSelected = (parsed: ParsedPlace) => {
    setPlace(parsed);
    setAddressText(parsed.query);
    setError(null);
  };

  const goAuthenticated = (path: string) => {
    if (!isAuthenticated) {
      navigate('/login', {
        state: withAuthBackground(location, { from: path }),
      });
      return;
    }
    navigate(path);
  };

  const { strips, photos } = useHomeListings();
  const rides = useMemo(
    () =>
      [...strips.nearYou, ...strips.bestValue, ...strips.newHosts]
        .map((i) => ({
          title: rideName(i.listing),
          price: Number(i.listing.pricePerDay) || 0,
          photo: listingPhotoUrl(i.listing),
        }))
        .filter((r) => r.photo && r.price > 0),
    [strips],
  );

  const listRide = () => goAuthenticated('/profile/list-your-ride');

  return (
    <PageShell hideHeader width="bleed">
      <PageMeta {...HOME_SEO} />

      <section className="hm-hero">
        <div className="hm-hero__header">
          <SiteHeader tone="hero" static />
        </div>
        <HeroCanvas />
        <div className="hm-hero__copy">
          <h1 className="hm-hero__title hm-rise">
            Experience more,
            <br />
            together.
          </h1>
          <p className="hm-hero__sub hm-rise hm-rise--1">
            Rent rides from people near you — or earn with your own.
          </p>
        </div>
      </section>

      <div className="hm-wrap hm-searchwrap">
        <form
          className="hm-search ui-glass hm-rise hm-rise--2"
          onSubmit={onSubmit}
          noValidate
          role="search"
          aria-label="Search rides"
        >
          <div className="hm-field hm-field--where">
            <span className="hm-field__cap">Where</span>
            <PlacesAutocomplete
              value={addressText}
              listClosedToken={placesListClosedToken}
              showLabel={false}
              placeholder="City, airport or address"
              bias={
                place?.latitude != null && place?.longitude != null
                  ? { latitude: place.latitude, longitude: place.longitude }
                  : null
              }
              onChange={(text) => {
                setAddressText(text);
                if (text.trim()) setPlace(null);
              }}
              onPlaceSelected={onPlaceSelected}
            />
          </div>
          <div className="hm-field hm-field--when">
            <span className="hm-field__cap">Pick up</span>
            <div className="hm-field__value">
              <DateField
                value={startDate}
                onChange={onStartDateChange}
                min={todayDateInput()}
                aria-label="Pick up date"
              />
              <SearchTimePicker
                value={startTime}
                onChange={onStartTimeChange}
                aria-label="Pick up time"
              />
            </div>
          </div>
          <div className="hm-field hm-field--when">
            <span className="hm-field__cap">Return</span>
            <div className="hm-field__value">
              <DateField
                value={endDate}
                onChange={onEndDateChange}
                min={startDate || todayDateInput()}
                aria-label="Return date"
              />
              <SearchTimePicker
                value={endTime}
                onChange={onEndTimeChange}
                aria-label="Return time"
              />
            </div>
          </div>
          <button type="submit" className="hm-search__go">
            <SearchIcon size={20} />
            Search
          </button>
        </form>
        {error ? (
          <p className="hm-search__error" role="alert">
            {error}
          </p>
        ) : null}
        <button type="button" className="hm-search__more" onClick={goAdvancedSearch}>
          More advanced search
        </button>
      </div>

      <DiscoveryStrips strips={strips} />

      <GuestShowcase rides={rides} onSeeHow={() => setHowVideo('renting')} />
      <HostShowcase photos={photos} onList={listRide} />
      <Coverage />
      {/* TODO(Michael): swap these two real listing photos for the marketing photos. */}
      <SplitCards
        rentPhoto={photos[0] ?? null}
        listPhoto={photos[1] ?? null}
        onList={listRide}
      />
      <Reviews />

      <Dialog
        open={howVideo !== null}
        onClose={() => setHowVideo(null)}
        title="How it works"
      >
        {howVideo ? (
          <video
            key={howVideo}
            className="hm-video"
            src={howVideo === 'listing' ? '/home/how-listing-works.mp4' : '/home/how-it-works.mp4'}
            poster={howVideo === 'listing' ? '/home/how-listing-works-cover.jpg' : '/home/how-it-works-cover.jpg'}
            controls
            autoPlay
            playsInline
          />
        ) : null}
      </Dialog>
    </PageShell>
  );
}
