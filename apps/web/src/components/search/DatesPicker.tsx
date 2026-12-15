import { useEffect, useMemo, useState } from 'react';
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery';
import {
  labelToMinutes,
  nearestAllowedTime,
  offeredTimes,
  dayClosed,
  zonedMinutes,
  zonedWallMs,
  minutesToLabel,
  type BlockedRange,
  type TimeRules,
} from '../../utils/guestPickupTimes';
import { getTripBillingDays } from '../../utils/listingCardMeta';
import Button from '../ui/Button';
import { ChevronIcon } from '../ui/icons';

export type DateRangeMs = { start: number; end: number };

type Props = {
  start: number | null;
  end: number | null;
  /** Host hours and trip-length rules. Without them, 30-minute steps. */
  rules?: TimeRules | null;
  /** Booked / blocked windows (epoch ms). Greyed out when given. */
  blocked?: BlockedRange[];
  /** The guest's own trips on this ride (epoch ms). A booking that starts inside one keeps its return time. */
  ownTrips?: DateRangeMs[];
  onApply: (range: DateRangeMs) => void;
  onClear?: () => void;
  /** Footer button text; gets the day count appended ("Show rides · 2 days"). */
  applyLabel?: string;
  /** Note under the calendar. */
  note?: string;
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DEFAULT_TIME = '10:00 AM';

const day0 = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a: Date | null, b: Date | null) =>
  !!a && !!b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

function toMs(day: Date, label: string, tz?: string | null): number {
  const minutes = labelToMinutes(label) ?? 600;
  return tz ? zonedWallMs(day, minutes, tz) : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes).getTime();
}

function fromMs(ms: number, tz?: string | null): { day: Date; time: string } {
  if (tz) {
    const p = zonedMinutes(ms, tz);
    return { day: new Date(p.y, p.m - 1, p.d), time: minutesToLabel(p.minutes) };
  }
  const d = new Date(ms);
  return { day: day0(d), time: minutesToLabel(d.getHours() * 60 + d.getMinutes()) };
}

/** Does a blocked window cover any part of this day? Uses the ride's clock when a zone is known. */
function dayBlocked(day: Date, blocked: BlockedRange[], tz?: string | null): boolean {
  const from = toMs(day, '12:00 AM', tz);
  const next = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  const to = toMs(next, '12:00 AM', tz);
  return blocked.some((r) => r.start < to && r.end > from);
}

export function formatDayTime(ms: number, tz?: string | null): string {
  const { day, time } = fromMs(ms, tz);
  return `${WEEKDAYS_SHORT[day.getDay()]}, ${MONTHS_SHORT[day.getMonth()]} ${day.getDate()} · ${time}`;
}

export function formatRangeShort(start: number | null, end: number | null, tz?: string | null): string {
  if (start == null || end == null) return '';
  const a = fromMs(start, tz).day;
  const b = fromMs(end, tz).day;
  if (a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear()) {
    return `${MONTHS_SHORT[a.getMonth()]} ${a.getDate()} – ${b.getDate()}`;
  }
  return `${MONTHS_SHORT[a.getMonth()]} ${a.getDate()} – ${MONTHS_SHORT[b.getMonth()]} ${b.getDate()}`;
}

export default function DatesPicker({ start, end, rules, blocked, ownTrips, onApply, onClear, applyLabel = 'Show rides', note }: Props) {
  const tz = rules?.timeZone ?? null;
  const phone = useMediaQuery(PHONE_QUERY);
  const months = phone ? 1 : 2;
  const today = useMemo(() => day0(new Date()), []);

  const initial = useMemo(() => {
    const s = start != null ? fromMs(start, tz) : null;
    const e = end != null ? fromMs(end, tz) : null;
    return { s, e };
    // Only the opening value matters; edits are local until applied.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [startDay, setStartDay] = useState<Date | null>(initial.s?.day ?? null);
  const [endDay, setEndDay] = useState<Date | null>(initial.e?.day ?? null);
  const [startTime, setStartTime] = useState(initial.s?.time ?? DEFAULT_TIME);
  const [endTime, setEndTime] = useState(initial.e?.time ?? DEFAULT_TIME);
  const [view, setView] = useState(() => {
    const base = initial.s?.day ?? today;
    return new Date(base.getFullYear(), base.getMonth(), 1);
  });
  const [hint, setHint] = useState<string | null>(null);

  const blockedList = blocked ?? [];
  const showBooked = blocked !== undefined;

  const startOptions = useMemo(
    () => (startDay ? offeredTimes({ rules, date: startDay, kind: 'pickup', blocked: blockedList }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [startDay, rules, blocked],
  );
  const endOptions = useMemo(() => {
    if (!endDay) return [];
    let opts = offeredTimes({ rules, date: endDay, kind: 'return', blocked: [] });
    if (startDay && sameDay(startDay, endDay)) {
      const floor = labelToMinutes(startTime) ?? 0;
      opts = opts.filter((o) => (labelToMinutes(o) ?? 0) > floor);
    }
    return opts;
  }, [endDay, startDay, startTime, rules]);

  // Keep chosen times inside what the host offers for the picked day.
  useEffect(() => {
    if (startDay && startOptions.length) setStartTime((t) => nearestAllowedTime(t, startOptions));
  }, [startDay, startOptions]);
  useEffect(() => {
    if (endDay && endOptions.length) setEndTime((t) => nearestAllowedTime(t, endOptions));
  }, [endDay, endOptions]);

  const startMs = startDay ? toMs(startDay, startTime, tz) : null;
  const endMs = endDay ? toMs(endDay, endTime, tz) : null;
  const valid = startMs != null && endMs != null && endMs > startMs && startOptions.length > 0 && endOptions.length > 0;
  const days = valid ? getTripBillingDays(startMs!, endMs!) : 0;

  const rulesProblem =
    valid && rules?.minTripDays && days < rules.minTripDays
      ? `This ride needs at least ${rules.minTripDays} day${rules.minTripDays === 1 ? '' : 's'}.`
      : valid && rules?.maxTripDays && days > rules.maxTripDays
        ? `This ride allows up to ${rules.maxTripDays} days.`
        : null;

  const pick = (day: Date) => {
    setHint(null);
    if (!startDay || (startDay && endDay)) {
      setStartDay(day);
      setEndDay(null);
      return;
    }
    if (day < startDay) {
      setStartDay(day);
      return;
    }
    if (showBooked) {
      const cursor = new Date(startDay);
      while (cursor <= day) {
        if (dayBlocked(cursor, blockedList, tz) || dayClosed(rules, cursor)) {
          setHint('That range includes days that aren’t available. Pick dates that avoid them.');
          setStartDay(day);
          setEndDay(null);
          return;
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }
    setEndDay(day);
    // Extending one of their own trips: keep its return time, so only whole days are added.
    const own = (ownTrips ?? []).find((t) => {
      const from = fromMs(t.start, tz).day;
      const to = fromMs(t.end, tz).day;
      return startDay >= from && startDay.getTime() <= to.getTime() + 24 * 60 * 60 * 1000;
    });
    if (own) setEndTime(fromMs(own.end, tz).time);
  };

  const shift = (delta: number) => setView((v) => new Date(v.getFullYear(), v.getMonth() + delta, 1));
  const canGoBack = view > new Date(today.getFullYear(), today.getMonth(), 1);

  const monthGrid = (first: Date) => {
    const y = first.getFullYear();
    const m = first.getMonth();
    const lead = first.getDay();
    const count = new Date(y, m + 1, 0).getDate();
    const cells: Array<Date | null> = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => new Date(y, m, i + 1))];
    return (
      <div className="dp-month" key={`${y}-${m}`}>
        <div className="dp-month__head">
          <button type="button" className="dp-nav" aria-label="Previous month" onClick={() => shift(-1)} disabled={!canGoBack} style={{ visibility: first.getTime() === view.getTime() ? 'visible' : 'hidden' }}>
            <ChevronIcon size={16} style={{ transform: 'rotate(180deg)' }} />
          </button>
          <h3 className="dp-month__title">{MONTHS[m]} {y}</h3>
          <button type="button" className="dp-nav" aria-label="Next month" onClick={() => shift(1)} style={{ visibility: first.getTime() === new Date(view.getFullYear(), view.getMonth() + months - 1, 1).getTime() ? 'visible' : 'hidden' }}>
            <ChevronIcon size={16} />
          </button>
        </div>
        <div className="dp-grid" role="group" aria-label={`${MONTHS[m]} ${y}`}>
          {WEEKDAYS_SHORT.map((w) => (
            <span key={w} className="dp-dow" aria-hidden="true">
              {w.charAt(0)}
            </span>
          ))}
          {cells.map((d, i) => {
            if (!d) return <span key={`b${i}`} />;
            const past = d < today;
            const booked = !past && showBooked && dayBlocked(d, blockedList, tz);
            const closed = !past && dayClosed(rules, d);
            const disabled = past || booked || closed;
            const isStart = sameDay(d, startDay);
            const isEnd = sameDay(d, endDay);
            const inRange = !!startDay && !!endDay && d > startDay && d < endDay;
            const cls = ['dp-day', isStart && 'is-start', isEnd && 'is-end', inRange && 'is-range', startDay && endDay && (isStart || isEnd) && 'is-cap', disabled && 'is-off', booked && 'is-booked']
              .filter(Boolean)
              .join(' ');
            return (
              <button
                key={d.toISOString()}
                type="button"
                className={cls}
                disabled={disabled}
                aria-pressed={isStart || isEnd}
                aria-label={`${WEEKDAYS_LONG[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}${booked ? ', already booked' : closed ? ', closed' : ''}`}
                onClick={() => pick(d)}
              >
                {d.getDate()}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const visible = Array.from({ length: months }, (_, i) => new Date(view.getFullYear(), view.getMonth() + i, 1));

  const timeTile = (kind: 'start' | 'end') => {
    const day = kind === 'start' ? startDay : endDay;
    const options = kind === 'start' ? startOptions : endOptions;
    const value = kind === 'start' ? startTime : endTime;
    const set = kind === 'start' ? setStartTime : setEndTime;
    const label = kind === 'start' ? 'Pick up' : 'Return';
    return (
      <div className="dp-tile">
        <span className="dp-tile__cap">{label}</span>
        {day ? (
          <span className="dp-tile__value">
            <span>{WEEKDAYS_SHORT[day.getDay()]}, {MONTHS_SHORT[day.getMonth()]} {day.getDate()}</span>
            {options.length ? (
              <>
                <span aria-hidden="true"> · </span>
                <select className="dp-time" aria-label={`${label} time`} value={value} onChange={(e) => set(e.target.value)}>
                  {options.map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              </>
            ) : (
              <span className="dp-tile__closed"> · Closed</span>
            )}
          </span>
        ) : (
          <span className="dp-tile__value dp-tile__value--empty">Add date</span>
        )}
      </div>
    );
  };

  const message = hint ?? rulesProblem ?? (valid ? null : startDay && endDay ? 'The host isn’t open at those times. Pick another day.' : null);

  return (
    <div className="dp">
      <div className="dp-tiles">
        {timeTile('start')}
        {timeTile('end')}
      </div>
      <div className="dp-months" style={{ gridTemplateColumns: `repeat(${months}, minmax(0, 1fr))` }}>{visible.map(monthGrid)}</div>
      <p className={message ? 'dp-note dp-note--warn' : 'dp-note'} role={message ? 'alert' : undefined}>
        {message ?? note ?? (showBooked ? 'Greyed-out days are already booked. Times follow the host’s pickup hours.' : 'Times follow the host’s hours once you pick a ride.')}
      </p>
      <div className="dp-foot">
        <Button
          variant="link"
          onClick={() => {
            setStartDay(null);
            setEndDay(null);
            setHint(null);
            onClear?.();
          }}
        >
          Clear
        </Button>
        <Button
          disabled={!valid || !!rulesProblem}
          onClick={() => valid && onApply({ start: startMs!, end: endMs! })}
        >
          {applyLabel}
          {valid ? ` · ${days} ${days === 1 ? 'day' : 'days'}` : ''}
        </Button>
      </div>
    </div>
  );
}
