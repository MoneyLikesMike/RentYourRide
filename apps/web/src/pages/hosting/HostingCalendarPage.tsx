import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  hostBlockedDays,
  hostListingCalendar,
  listHostListings,
} from '../../api/hostListings';
import { listingPhotoUrl, type ListingDetail } from '../../api/listings';
import { POLICY_COPY } from '../../constants/rentalPolicy.generated';
import HostingShell from '../../components/hosting/HostingShell';
import { Button, Note, Skeleton } from '../../components/ui';
import { rideLabel } from '../../utils/listingStatus';

type CalendarTrip = {
  bookingId: string;
  guestFirstName: string;
  start: string;
  end: string;
  startMs: number;
  endMs: number;
  startTime?: string;
  endTime?: string;
  role: 'pickup' | 'return' | 'middle';
};

type CalendarDay = {
  date: string;
  status: 'open' | 'blocked' | 'booked' | 'past';
  price: number | null;
  trips: CalendarTrip[];
};

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split('-').map(Number);
  const date = new Date(year, mon - 1 + delta, 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function monthTitle(month: string): string {
  const [year, mon] = month.split('-').map(Number);
  return `${MONTHS[mon - 1]} ${year}`;
}

function shortDate(ymd: string): string {
  const [, month, day] = String(ymd).split('-').map(Number);
  return `${SHORT[month - 1]} ${day}`;
}

function nextDay(ymd: string): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(year, month - 1, day + 1);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function blockedRuns(dates: string[]): string[] {
  const runs: Array<{ start: string; end: string }> = [];
  [...dates].sort().forEach((date) => {
    const last = runs[runs.length - 1];
    if (last && nextDay(last.end) === date) last.end = date;
    else runs.push({ start: date, end: date });
  });
  return runs.map((run) => {
    const range = run.start === run.end ? shortDate(run.start) : `${shortDate(run.start)} – ${shortDate(run.end)}`;
    return `Blocked · ${range}`;
  });
}

function dayTitle(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(year, month - 1, day).getDay()];
  return `${weekday}, ${SHORT[month - 1]} ${day}`;
}

function clock(ms: number, tz: string, booked?: string): string {
  if (booked) return booked;
  if (!ms) return '';
  try {
    return new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      timeZone: tz || 'America/Winnipeg',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

function monthModel(days: CalendarDay[]) {
  const trips: CalendarTrip[] = [];
  const seen = new Set<string>();
  (days || []).forEach((day) => {
    (day.trips || []).forEach((trip) => {
      if (seen.has(trip.bookingId)) return;
      seen.add(trip.bookingId);
      trips.push(trip);
    });
  });
  return {
    trips,
    blocked: (days || []).filter((day) => day.status === 'blocked').map((day) => day.date),
  };
}

function tripComingUp(trip: CalendarTrip, all: CalendarTrip[], tz: string): string {
  const name = trip.guestFirstName || 'Guest';
  const range = trip.start === trip.end ? shortDate(trip.start) : `${shortDate(trip.start)} – ${shortDate(trip.end)}`;
  const earlier = all.find((other) => other.bookingId !== trip.bookingId && other.end === trip.start);
  if (earlier) {
    return `${name} · ${range} · Picks up ${shortDate(trip.start)} at ${clock(trip.startMs, tz, trip.startTime)} · same day ${earlier.guestFirstName} returns`;
  }
  return `${name} · ${range} · Returns ${shortDate(trip.end)} at ${clock(trip.endMs, tz, trip.endTime)}`;
}

function tripColorIndex(trips: CalendarTrip[], bookingId: string): number {
  const ids = [...new Set(trips.map((t) => t.bookingId))];
  return Math.max(0, ids.indexOf(bookingId));
}

function Body() {
  const [params, setParams] = useSearchParams();
  const [rides, setRides] = useState<ListingDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [calLoading, setCalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [days, setDays] = useState<CalendarDay[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const today = new Date();
  const [month, setMonth] = useState(
    `${today.getFullYear()}-${pad(today.getMonth() + 1)}`,
  );
  const dragRef = useRef<{ active: boolean; dates: Set<string>; mode: 'add' | 'remove' | null }>({
    active: false,
    dates: new Set(),
    mode: null,
  });
  const [dragDates, setDragDates] = useState<string[]>([]);

  const rideId = params.get('ride') || '';

  const loadRides = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listHostListings();
      setRides(list);
      if (!rideId && list[0]?.id) {
        setParams({ ride: list[0].id }, { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load calendar');
    } finally {
      setLoading(false);
    }
  }, [rideId, setParams]);

  const active = rides.find((row) => String(row.id) === String(rideId)) || rides[0] || null;
  const listingId = active?.id || '';
  const tz = (active as { timeZone?: string } | null)?.timeZone || 'America/Winnipeg';
  const bufferHours =
    active?.turnoverMinutes == null
      ? null
      : active.turnoverMinutes === -1
        ? null
        : Math.round((active.turnoverMinutes ?? 120) / 60);
  const supportsTurnover = active?.turnoverMinutes != null;

  const loadCalendar = useCallback(async () => {
    if (!listingId) {
      setDays([]);
      return;
    }
    setCalLoading(true);
    try {
      const body = (await hostListingCalendar(listingId, month)) as { days?: CalendarDay[] };
      setDays(Array.isArray(body?.days) ? body.days : []);
    } catch {
      setDays([]);
    } finally {
      setCalLoading(false);
    }
  }, [listingId, month]);

  useEffect(() => {
    void loadRides();
  }, [loadRides]);

  useEffect(() => {
    void loadCalendar();
  }, [loadCalendar]);

  const { trips, blocked } = useMemo(() => monthModel(days), [days]);
  const todayKey = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  const upcomingTrips = useMemo(
    () => trips.filter((trip) => trip.end >= todayKey),
    [trips, todayKey],
  );
  const selectedDay = days.find((day) => day.date === selected) || null;
  const photo = active ? listingPhotoUrl(active) : null;
  const name = active ? rideLabel(active) : 'New ride';

  const grid = useMemo(() => {
    const [year, mon] = month.split('-').map(Number);
    const first = new Date(year, mon - 1, 1);
    const startPad = (first.getDay() + 6) % 7;
    const count = new Date(year, mon, 0).getDate();
    const byDate = new Map(days.map((d) => [d.date, d]));
    const cells: Array<{ key: string; day: number | null; data: CalendarDay | null }> = [];
    for (let i = 0; i < startPad; i += 1) cells.push({ key: `pad-${i}`, day: null, data: null });
    for (let day = 1; day <= count; day += 1) {
      const iso = `${year}-${pad(mon)}-${pad(day)}`;
      cells.push({ key: iso, day, data: byDate.get(iso) || null });
    }
    return cells;
  }, [month, days]);

  const flashSaved = () => {
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1200);
  };

  const applyBlock = async (add: string[], remove: string[]) => {
    if (!listingId || (!add.length && !remove.length)) return;
    setError(null);
    const prev = days;
    setDays((rows) =>
      rows.map((row) => {
        if (add.includes(row.date) && row.status === 'open') return { ...row, status: 'blocked' };
        if (remove.includes(row.date) && row.status === 'blocked') return { ...row, status: 'open' };
        return row;
      }),
    );
    try {
      await hostBlockedDays(listingId, { add, remove });
      flashSaved();
      await loadCalendar();
    } catch (err) {
      setDays(prev);
      setError(err instanceof Error ? err.message : 'Could not update day');
    }
  };

  const onDayClick = (iso: string) => {
    const day = days.find((item) => item.date === iso);
    if (!day || day.status === 'past') return;
    if (day.status === 'booked' || (day.trips || []).length) {
      setSelected(iso);
      return;
    }
    if (day.status === 'blocked') void applyBlock([], [iso]);
    else void applyBlock([iso], []);
  };

  const onPointerDown = (iso: string) => {
    const day = days.find((item) => item.date === iso);
    if (!day || day.status === 'past' || day.status === 'booked' || (day.trips || []).length) return;
    dragRef.current = {
      active: true,
      dates: new Set([iso]),
      mode: day.status === 'blocked' ? 'remove' : 'add',
    };
    setDragDates([iso]);
  };

  const onPointerEnter = (iso: string) => {
    if (!dragRef.current.active) return;
    const day = days.find((item) => item.date === iso);
    if (!day || day.status === 'past' || day.status === 'booked' || (day.trips || []).length) return;
    dragRef.current.dates.add(iso);
    setDragDates([...dragRef.current.dates]);
  };

  const onPointerUp = () => {
    if (!dragRef.current.active) return;
    const { dates, mode } = dragRef.current;
    dragRef.current = { active: false, dates: new Set(), mode: null };
    setDragDates([]);
    const list = [...dates];
    if (mode === 'add') void applyBlock(list, []);
    else if (mode === 'remove') void applyBlock([], list);
  };

  useEffect(() => {
    const up = () => onPointerUp();
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listingId, days]);

  if (loading) {
    return (
      <div className="acct-page" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={320} />
      </div>
    );
  }

  if (!rides.length) {
    return (
      <div className="acct-page">
        <h1 className="acct-title">Calendar</h1>
        <p className="acct-muted">List a ride first to block dates.</p>
        <Button href="/list-your-ride">List your ride</Button>
      </div>
    );
  }

  return (
    <div className="acct-page host-cal" onPointerLeave={onPointerUp}>
      <div className="host-cal__head">
        <div>
          <h1 className="acct-title">Calendar</h1>
          <p className="acct-muted">
            Tap a day to block it. Drag across days to block a range. Tap a booked day for its trips.
          </p>
        </div>
        <div className="host-cal__head-actions">
          <span className={`host-cal__saved${savedFlash ? ' is-on' : ''}`} aria-live="polite">
            {savedFlash ? 'Saved' : calLoading ? 'Updating…' : ''}
          </span>
          <Button
            onClick={() => {
              flashSaved();
              void loadCalendar();
            }}
          >
            Save
          </Button>
        </div>
      </div>

      {error ? (
        <Note tone="error" title="Couldn’t update">
          <p>{error}</p>
        </Note>
      ) : null}

      <div className="host-cal__layout">
        <div className="host-cal__month">
      <div className="host-cal__switcher">
        {rides.map((ride) => {
          const on = String(ride.id) === String(listingId);
          const thumb = listingPhotoUrl(ride);
          return (
            <button
              key={ride.id}
              type="button"
              className={`host-cal__chip${on ? ' is-on' : ''}`}
              onClick={() => setParams({ ride: ride.id })}
            >
              {thumb ? <img src={thumb} alt="" /> : <span className="host-cal__chip-empty" />}
              <span>{rideLabel(ride)}</span>
            </button>
          );
        })}
      </div>

      {active ? (
        <div className="host-cal__active">
          {photo ? (
            <img src={photo} alt="" className="host-cal__thumb" />
          ) : (
            <div className="host-cal__thumb host-cal__thumb--empty" aria-hidden />
          )}
          <div>
            <b>{name}</b>
            <div className="acct-muted">{active.city || 'Your city'}</div>
          </div>
        </div>
      ) : null}

      <div className="host-cal__nav">
        <Button variant="secondary" onClick={() => setMonth((m) => shiftMonth(m, -1))}>
          ‹
        </Button>
        <b>{monthTitle(month)}</b>
        <Button variant="secondary" onClick={() => setMonth((m) => shiftMonth(m, 1))}>
          ›
        </Button>
      </div>

      <div className="host-cal__board" role="grid" aria-label="Host calendar">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
          <div key={d} className="host-cal__dow">
            {d}
          </div>
        ))}
        {grid.map((cell) => {
          if (cell.day == null || !cell.data) {
            return <div key={cell.key} className="host-cal__cell host-cal__cell--empty" />;
          }
          const day = cell.data;
          const dragHover = dragDates.includes(day.date);
          const tripList = day.trips || [];
          const returning = tripList.find((t) => t.role === 'return' || t.end === day.date);
          const picking = tripList.find(
            (t) => (t.role === 'pickup' || t.start === day.date) && t.bookingId !== returning?.bookingId,
          );
          const sameDay = Boolean(supportsTurnover && returning && picking);
          const firstTrip = tripList[0];
          const colorN = firstTrip ? tripColorIndex(trips, firstTrip.bookingId) % 2 : 0;
          const [y, m, d] = day.date.split('-').map(Number);
          const weekStart = new Date(y, m - 1, d).getDay() === 1; // Monday-first grid
          const classes = [
            'host-cal__cell',
            day.status === 'past' ? 'is-past' : '',
            day.status === 'blocked' || (dragHover && dragRef.current.mode === 'add') ? 'is-blocked' : '',
            day.status === 'booked' ? 'is-booked' : '',
            sameDay ? 'is-turnover' : '',
            colorN === 1 ? 'is-alt' : '',
            selected === day.date ? 'is-selected' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const labelBits = [
            dayTitle(day.date),
            day.status === 'blocked' ? 'blocked' : day.status === 'booked' ? 'booked' : day.status === 'past' ? 'past' : 'open',
            day.price != null ? `$${Math.round(day.price)}` : '',
            firstTrip?.guestFirstName || '',
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <button
              key={cell.key}
              type="button"
              className={classes}
              aria-label={labelBits}
              disabled={day.status === 'past'}
              onClick={() => onDayClick(day.date)}
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                onPointerDown(day.date);
              }}
              onPointerEnter={() => onPointerEnter(day.date)}
            >
              <span className="host-cal__num">
                {cell.day}
                {sameDay ? <span className="host-cal__badge">2</span> : null}
              </span>
              {day.status === 'open' && day.price != null ? (
                <span className="host-cal__price">${Math.round(day.price)}</span>
              ) : null}
              {firstTrip && day.status === 'booked' ? (
                <span className="host-cal__bar">
                  {firstTrip.role === 'pickup' || firstTrip.start === day.date || weekStart
                    ? firstTrip.guestFirstName
                    : '\u00a0'}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="host-cal__legend">
        {[
          ['Booked', 'booked'],
          ['Same-day turnover', 'turnover'],
          ['Blocked', 'blocked'],
          ['Open', 'open'],
        ].map(([label, kind]) => (
          <span key={kind} className="host-cal__legend-item">
            <i className={`host-cal__dot host-cal__dot--${kind}`} />
            {label}
          </span>
        ))}
      </div>
        </div>

        <aside className="host-cal__side" aria-label="Day and upcoming">
      {selectedDay ? (
        <div className="host-cal__day-panel" aria-label={dayTitle(selectedDay.date)}>
          <div className="host-cal__day-panel-head">
            <b>{dayTitle(selectedDay.date)}</b>
            <button type="button" className="host-cal__close" onClick={() => setSelected(null)}>
              Close
            </button>
          </div>
          <DayPanel
            day={selectedDay}
            tz={tz}
            bufferHours={bufferHours}
            supportsTurnover={supportsTurnover}
          />
        </div>
      ) : (
        <div className="host-cal__day-panel">
          <b>Select a day</b>
          <p className="acct-muted">Tap a day to see its trips, or to block it.</p>
        </div>
      )}

      <div className="host-cal__coming">
        <h2 className="host-payouts__section-title">Coming up</h2>
        {upcomingTrips.map((trip) => (
          <div key={trip.bookingId} className="host-cal__coming-row">
            <span>{tripComingUp(trip, upcomingTrips, tz)}</span>
            <Link to={`/profile/trips/${encodeURIComponent(trip.bookingId)}?role=host`}>View</Link>
          </div>
        ))}
        {blockedRuns(blocked.filter((d) => d >= todayKey)).map((label) => (
          <p key={label} className="acct-muted">
            {label}
          </p>
        ))}
        {!upcomingTrips.length && !blocked.some((d) => d >= todayKey) ? (
          <p className="acct-muted">Nothing coming up.</p>
        ) : null}
      </div>

      <div className="host-cal__away">
        <b>Away for a while?</b>
        <p className="acct-muted">Existing trips stay booked.</p>
        {listingId ? (
          <Link to={`/hosting/rides/${encodeURIComponent(listingId)}`}>Snooze</Link>
        ) : null}
      </div>
        </aside>
      </div>
    </div>
  );
}

function DayPanel({
  day,
  tz,
  bufferHours,
  supportsTurnover,
}: {
  day: CalendarDay;
  tz: string;
  bufferHours: number | null;
  supportsTurnover: boolean;
}) {
  const trips = [...(day.trips || [])].sort((a, b) => a.endMs - b.endMs);
  const returning = trips.find((trip) => trip.role === 'return' || trip.end === day.date);
  const next = trips.find(
    (trip) => (trip.role === 'pickup' || trip.start === day.date) && trip.bookingId !== returning?.bookingId,
  );
  const sameDay = Boolean(supportsTurnover && returning && next);
  const rows = [
    returning
      ? {
          key: 'return',
          time: clock(returning.endMs, tz, returning.endTime),
          label: `${returning.guestFirstName} returns`,
          detail: '',
        }
      : null,
    sameDay
      ? {
          key: 'gap',
          time: '',
          label: bufferHours == null ? 'Next day' : `Your ${bufferHours} hours between trips`,
          detail: 'No one can book in this window.',
        }
      : null,
    next
      ? {
          key: 'pickup',
          time: clock(next.startMs, tz, next.startTime),
          label: `${next.guestFirstName} picks up`,
          detail: '',
        }
      : null,
  ].filter(Boolean) as Array<{ key: string; time: string; label: string; detail: string }>;

  if (!rows.length) {
    return <p className="acct-muted">No trips on this day.</p>;
  }

  return (
    <div className="host-cal__panel-body">
      {sameDay ? <span className="host-cal__turnover-chip">2 trips · same-day turnover</span> : null}
      <div className="host-cal__timeline">
        {rows.map((row) => (
          <div key={row.key} className="host-cal__time-row">
            <span className="host-cal__time">{row.time}</span>
            <div>
              <b>{row.label}</b>
              {row.detail ? <div className="acct-muted">{row.detail}</div> : null}
            </div>
          </div>
        ))}
      </div>
      {sameDay ? (
        <div className="host-cal__late-note">
          <b>If the return runs late</b>
          <p className="acct-muted">{`We text the next guest right away. The late-return charge goes to you, including the ${POLICY_COPY.inconvenienceLabel} inconvenience fee in full.`}</p>
        </div>
      ) : null}
      {[returning, next].filter(Boolean).map((trip) => (
        <Button
          key={trip!.bookingId}
          variant="secondary"
          href={`/profile/trips/${encodeURIComponent(trip!.bookingId)}?role=host`}
        >
          View {trip!.guestFirstName}&apos;s trip
        </Button>
      ))}
    </div>
  );
}

export default function HostingCalendarPage() {
  return (
    <HostingShell title="Calendar">
      <Body />
    </HostingShell>
  );
}
