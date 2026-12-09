import moment from 'moment-timezone';
import { DEFAULT_BOOKING_TZ } from '../bookings/booking-time';

export const ADMIN_OVERVIEW_TZ = DEFAULT_BOOKING_TZ;

export type OverviewInstantRange = {
  startUtc: Date;
  endUtc: Date;
  previousStartUtc: Date;
  previousEndUtc: Date;
  labelFrom: string;
  labelTo: string;
};

/** Inclusive Winnipeg calendar days; `to` defaults to `from` when only one date is passed. */
export function overviewRangeFromQuery(
  from?: string,
  to?: string,
  now = new Date(),
): OverviewInstantRange {
  const mNow = moment(now).tz(ADMIN_OVERVIEW_TZ);
  let startDay = from?.trim();
  let endDay = to?.trim();
  if (!startDay && !endDay) {
    endDay = mNow.format('YYYY-MM-DD');
    startDay = mNow.clone().subtract(6, 'days').format('YYYY-MM-DD');
  } else if (startDay && !endDay) {
    endDay = startDay;
  } else if (!startDay && endDay) {
    startDay = endDay;
  }
  const startUtc = moment.tz(startDay!, 'YYYY-MM-DD', ADMIN_OVERVIEW_TZ).startOf('day').toDate();
  const endUtc = moment.tz(endDay!, 'YYYY-MM-DD', ADMIN_OVERVIEW_TZ).endOf('day').toDate();
  const spanMs = endUtc.getTime() - startUtc.getTime() + 1;
  const previousEndUtc = new Date(startUtc.getTime() - 1);
  const previousStartUtc = new Date(previousEndUtc.getTime() - spanMs + 1);
  return {
    startUtc,
    endUtc,
    previousStartUtc,
    previousEndUtc,
    labelFrom: startDay!,
    labelTo: endDay!,
  };
}

export function winnipegDayKey(instant: Date): string {
  return moment(instant).tz(ADMIN_OVERVIEW_TZ).format('YYYY-MM-DD');
}

export function comparePeriod(
  current: number,
  previous: number,
): { value: number; previous: number; delta: number; deltaPct: number | null } {
  const delta = current - previous;
  const deltaPct =
    previous === 0 ? (current === 0 ? 0 : null) : Math.round((delta / previous) * 1000) / 10;
  return { value: current, previous, delta, deltaPct };
}