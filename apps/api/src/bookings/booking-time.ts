import moment from 'moment-timezone';

/**
 * Booking times are the car's local wall-clock time (like Turo/Airbnb), never the
 * guest's device time. The server turns a trip date + picked time into an exact
 * instant using the listing's timezone.
 */

export const DEFAULT_BOOKING_TZ = 'America/Winnipeg';

/** [province code (exact case), province name, timezone] */
const PROVINCE_TZ: Array<[string, RegExp, string]> = [
  ['MB', /manitoba/i, 'America/Winnipeg'],
  ['ON', /ontario/i, 'America/Toronto'],
  ['QC', /qu[eé]bec/i, 'America/Toronto'],
  ['SK', /saskatchewan/i, 'America/Regina'],
  ['AB', /alberta/i, 'America/Edmonton'],
  ['BC', /british columbia/i, 'America/Vancouver'],
  ['NS', /nova scotia/i, 'America/Halifax'],
  ['NB', /new brunswick/i, 'America/Moncton'],
  ['PE', /prince edward island/i, 'America/Halifax'],
  ['NL', /newfoundland/i, 'America/St_Johns'],
  ['YT', /yukon/i, 'America/Whitehorse'],
  ['NT', /northwest territories/i, 'America/Yellowknife'],
  ['NU', /nunavut/i, 'America/Iqaluit'],
];

function provinceTimeZone(segment: string): string | null {
  const codes: string[] = segment.match(/\b[A-Z]{2}\b/g) ?? [];
  const hit = PROVINCE_TZ.find(([code, name]) => codes.includes(code) || name.test(segment));
  return hit ? hit[2] : null;
}

/**
 * Many listings only store a city name (no "BC" / "ON" in the public address).
 * Match well-known Canadian cities before falling back to coordinates / Winnipeg.
 */
const CITY_TZ: Array<[RegExp, string]> = [
  [
    /\b(west vancouver|north vancouver|vancouver|victoria|burnaby|richmond|surrey|kelowna|abbotsford|coquitlam|langley)\b/i,
    'America/Vancouver',
  ],
  [/\b(calgary|edmonton|banff|red deer|lethbridge|fort mcmurray)\b/i, 'America/Edmonton'],
  [/\b(saskatoon|regina|moose jaw|prince albert)\b/i, 'America/Regina'],
  [/\b(winnipeg|brandon|headingley|steinbach)\b/i, 'America/Winnipeg'],
  [
    /\b(toronto|ottawa|mississauga|hamilton|london|kingston|quinte west|belleville|barrie|kitchener|waterloo|brampton|markham|vaughan|oakville|burlington|guelph|windsor|oshawa|thunder bay)\b/i,
    'America/Toronto',
  ],
  [/\b(montr[eé]al|montreal|qu[eé]bec(?: city)?|gatineau|laval|longueuil|sherbrooke)\b/i, 'America/Toronto'],
  [/\b(halifax|dartmouth|sydney)\b/i, 'America/Halifax'],
  [/\b(moncton|saint john|fredericton)\b/i, 'America/Moncton'],
  [/\b(charlottetown)\b/i, 'America/Halifax'],
  [/\b(st\.?\s*john'?s|saint john'?s)\b/i, 'America/St_Johns'],
  [/\b(whitehorse)\b/i, 'America/Whitehorse'],
  [/\b(yellowknife)\b/i, 'America/Yellowknife'],
  [/\b(iqaluit)\b/i, 'America/Iqaluit'],
];

function cityTimeZone(text: string): string | null {
  const hit = CITY_TZ.find(([re]) => re.test(text));
  return hit ? hit[1] : null;
}

/**
 * Rough Canada (and nearby) longitude bands when the address has no province/city hit.
 * Good enough for marketplace pickup TZ; province/city remain preferred when present.
 */
function coordsTimeZone(lat?: number | null, lng?: number | null): string | null {
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  // Outside a generous Canada / northern US box — do not guess.
  if (lat < 41 || lat > 84 || lng > -52 || lng < -141) return null;
  if (lng <= -120) return 'America/Vancouver';
  if (lng <= -110) return 'America/Edmonton';
  if (lng <= -101.5) return 'America/Regina';
  if (lng <= -90) return 'America/Winnipeg';
  if (lng <= -66.5) return 'America/Toronto';
  if (lng <= -56) return 'America/Halifax';
  return 'America/St_Johns';
}

export type ListingTimeZoneInput = {
  pickupAddress?: string | null;
  city?: string | null;
  licenseProvince?: string | null;
  latitude?: number | null;
  longitude?: number | null;
} | null | undefined;

/** Listing timezone from address / city / coords, falling back to Winnipeg. */
export function listingTimeZone(listing: ListingTimeZoneInput): string {
  const parts = [listing?.pickupAddress, listing?.city, listing?.licenseProvince].filter(
    (p): p is string => typeof p === 'string' && p.trim() !== '',
  );
  for (const text of parts) {
    // Province usually sits right before the postal code / country: "..., Winnipeg, MB R3B 3N2, Canada".
    const segments = text.split(',').map((s) => s.trim()).reverse();
    for (const seg of segments) {
      const tz = provinceTimeZone(seg);
      if (tz) return tz;
    }
  }
  for (const text of parts) {
    const tz = cityTimeZone(text);
    if (tz) return tz;
  }
  return coordsTimeZone(listing?.latitude, listing?.longitude) ?? DEFAULT_BOOKING_TZ;
}

function zonedParts(ms: number, tz: string) {
  const m = moment.tz(ms, tz);
  return { y: m.year(), m: m.month() + 1, d: m.date(), h: m.hour(), min: m.minute() };
}

/** Exact instant for a wall-clock date + minutes-after-midnight in `tz`. */
export function zonedWallTimeToUtc(ymd: string, minutes: number, tz: string): number {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;
  return moment.tz(`${ymd} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, 'YYYY-MM-DD HH:mm', tz).valueOf();
}

/** "YYYY-MM-DD" for `ms` in `tz`. */
export function ymdInZone(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('YYYY-MM-DD');
}

/** "10:00 AM" → 600. Returns null for anything unparseable. */
export function parseTimeLabel(label: unknown): number | null {
  const m = String(label ?? '').trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[3]?.toUpperCase();
  if (min > 59 || h > 23 || (ampm && (h < 1 || h > 12))) return null;
  if (ampm === 'PM' && h !== 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return h * 60 + min;
}

/** 600 → "10:00 AM" (same format the app uses). */
export function formatTimeLabel(minutes: number): string {
  const h24 = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h24 % 12 || 12}:${String(m).padStart(2, '0')} ${h24 < 12 ? 'AM' : 'PM'}`;
}

const ZONE_ABBR: Record<string, string> = {
  'America/Winnipeg': 'CT',
  'America/Regina': 'CT',
  'America/Chicago': 'CT',
  'America/Toronto': 'ET',
  'America/Iqaluit': 'ET',
  'America/New_York': 'ET',
  'America/Edmonton': 'MT',
  'America/Yellowknife': 'MT',
  'America/Denver': 'MT',
  'America/Vancouver': 'PT',
  'America/Los_Angeles': 'PT',
  'America/Halifax': 'AT',
  'America/Moncton': 'AT',
  'America/St_Johns': 'NT',
};

/** "CT", "ET", "MT", … for display next to a booking time. */
export function timeZoneShortName(tz: string, _ms = Date.now()): string {
  return ZONE_ABBR[tz] || '';
}

/** "10:00 AM" in `tz` from a UTC instant (bundled tz data, not Intl). */
export function formatZonedClock(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('h:mm A');
}

/** "December 5, 2026" */
export function formatZonedDateLong(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('MMMM D, YYYY');
}

/** "Dec 5" */
export function formatZonedDateShort(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('MMM D');
}

/** "Dec" */
export function formatZonedMonthShort(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('MMM');
}

/** "5" */
export function formatZonedDay(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('D');
}

/** "2026" */
export function formatZonedYear(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('YYYY');
}

/** "Sat" */
export function formatZonedWeekdayShort(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('ddd');
}

/** "Sat, Dec 5" */
export function formatZonedWeekdayDate(ms: number, tz: string): string {
  return moment.tz(ms, tz).format('ddd, MMM D');
}

/** "December 5, 2026 at 10:00 AM" */
export function formatZonedDateTime(ms: number, tz: string): string {
  return `${formatZonedDateLong(ms, tz)} at ${formatZonedClock(ms, tz)}`;
}

/** "JUN 10, 2020 - 12:00 AM" (Stripe charge description style). */
export function formatZonedStripeDateTime(
  ms: number,
  tz: string,
  timeOverride?: string | null,
): string {
  const m = moment.tz(ms, tz);
  const booked = typeof timeOverride === 'string' ? timeOverride.trim() : '';
  const time = booked || m.format('h:mm A');
  return `${m.format('MMM').toUpperCase()} ${m.format('D')}, ${m.format('YYYY')} - ${time}`;
}

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const HALF_HOUR = 30 * 60 * 1000;

/**
 * Trip date the guest picked. New clients send it explicitly; older app builds send
 * midnight of that date in the phone's timezone (02:00–11:00 UTC across North America),
 * otherwise the timestamp is a full date-time and we read its date in the car's timezone.
 */
export function tripDateFromClient(ms: number, explicit: unknown, tz: string): string {
  if (typeof explicit === 'string' && YMD.test(explicit)) return explicit;
  const utcMinutes = new Date(ms).getUTCHours() * 60 + new Date(ms).getUTCMinutes();
  const looksLikeDeviceMidnight = ms % HALF_HOUR === 0 && utcMinutes >= 120 && utcMinutes <= 660;
  if (looksLikeDeviceMidnight) return new Date(ms).toISOString().slice(0, 10);
  return ymdInZone(ms, tz);
}

export interface NormalizedBookingDates {
  start: number;
  end: number;
  startTime: string;
  endTime: string;
  startDate: string;
  endDate: string;
  timeZone: string;
}

/** Server-authoritative booking dates in the car's timezone. */
export function normalizeBookingDates(
  raw: Record<string, unknown> | null | undefined,
  tz: string,
): NormalizedBookingDates | null {
  const startMs = Number(raw?.start);
  const endMs = Number(raw?.end);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return null;
  const startDate = tripDateFromClient(startMs, raw?.startDate, tz);
  const endDate = tripDateFromClient(endMs, raw?.endDate, tz);
  const startMin = parseTimeLabel(raw?.startTime) ?? zonedParts(startMs, tz).h * 60 + zonedParts(startMs, tz).min;
  const endMin = parseTimeLabel(raw?.endTime) ?? zonedParts(endMs, tz).h * 60 + zonedParts(endMs, tz).min;
  return {
    start: zonedWallTimeToUtc(startDate, startMin, tz),
    end: zonedWallTimeToUtc(endDate, endMin, tz),
    startTime: formatTimeLabel(startMin),
    endTime: formatTimeLabel(endMin),
    startDate,
    endDate,
    timeZone: tz,
  };
}

/** True when the trip start instant is strictly before `nowMs` (RYRA-440). */
export function isTripStartInPast(startMs: number, nowMs = Date.now()): boolean {
  return Number.isFinite(startMs) && startMs < nowMs;
}

/** True when end is on or before start (RYRA-441). Same-day OK if end > start. */
export function isTripEndOnOrBeforeStart(endMs: number, startMs: number): boolean {
  return Number.isFinite(endMs) && Number.isFinite(startMs) && endMs <= startMs;
}


/** Compare IANA tzdata labels like "2026e" / "2025a". */
export function tzDataAtLeast(actual: string | undefined, minimum: string): boolean {
  const parse = (value: string) => {
    const match = String(value || '')
      .trim()
      .toLowerCase()
      .match(/^(\d{4})([a-z])$/);
    return match ? { year: Number(match[1]), letter: match[2] } : null;
  };
  const have = parse(actual || '');
  const need = parse(minimum);
  if (!have || !need) return false;
  return have.year > need.year || (have.year === need.year && have.letter >= need.letter);
}

export function bundledTimeZoneHealth() {
  const zone = 'America/Winnipeg';
  const expectedUtc = zonedWallTimeToUtc('2026-12-04', 10 * 60, zone);
  const intlClock = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(expectedUtc));
  const bundledClock = formatZonedClock(expectedUtc, zone);
  const bundledH23 = moment.tz(expectedUtc, zone).format('HH:mm');
  const runtimeTz = process.versions?.tz;
  return {
    zone,
    bundledUtcIso: new Date(expectedUtc).toISOString(),
    intlClock,
    bundledClock: bundledH23,
    runtimeTz,
    ok:
      intlClock === '10:00' &&
      bundledH23 === '10:00' &&
      bundledClock === '10:00 AM' &&
      tzDataAtLeast(runtimeTz, '2026e'),
  };
}
