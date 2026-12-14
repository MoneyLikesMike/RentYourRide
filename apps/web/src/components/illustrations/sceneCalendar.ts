import { partsInZone, rideTimeZone, tripWallDate, type Wall } from '../../utils/tripLocalDate';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Two rows of seven days, as drawn in the trip-confirmed and request-declined scenes. */
export type TripGrid = { month: string; cells: Array<{ day: number; on: boolean }> };

/** The calendar on the extension scenes ships with placeholder text (NOV 29 → 30). */
export type SceneCalendar = {
  /** The "+1 day" badge on the extension scenes. */
  plusDays?: number | null;
  /** The two-week grid on the trip-confirmed scene, with the trip's days lit. */
  grid?: TripGrid | null;
  /** The guest's first letter on the trip-confirmed scene. */
  initial?: string | null;
  /** Three letters, any case: "Jan" or "JAN". */
  month?: string | null;
  /** The day the calendar flips from. */
  fromDay?: string | number | null;
  /** The new return day it flips to. */
  toDay?: string | number | null;
};

function clean(value: string | number | null | undefined): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text : null;
}

function dayNumber(w: Wall): number {
  return Math.round(Date.UTC(w.y, w.m - 1, w.d) / 86_400_000);
}

/** Days from one calendar day to another (not hours, so a DST change cannot shift it). */
export function wallDaysBetween(from: Wall, to: Wall): number {
  return dayNumber(to) - dayNumber(from);
}

/** The week the trip starts in, then the next week, with every trip day in view lit. */
export function tripGrid(start: Wall, end: Wall): TripGrid {
  const first = dayNumber(start);
  const weekday = new Date(first * 86_400_000).getUTCDay(); // 0 = Sunday
  const gridStart = first - weekday;
  const last = Math.max(dayNumber(end), first);
  const cells = Array.from({ length: 14 }, (_, i) => {
    const n = gridStart + i;
    return { day: new Date(n * 86_400_000).getUTCDate(), on: n >= first && n <= last };
  });
  return { month: MONTHS[start.m - 1], cells };
}

type Dates = Record<string, any> | null | undefined;
type Listing = Record<string, any> | null | undefined;

/** The extension calendar in the ride's own time zone, the same days the page text shows. */
export function extensionCalendarFor(
  bookingDates: Dates,
  listing: Listing,
  fromMs: number | undefined,
  toMs: number | undefined,
  /** Days the outcome added, when the server says (a merge adds several rows). Wins over the date gap. */
  days?: number | null,
): SceneCalendar | undefined {
  if (!toMs || !Number.isFinite(Number(toMs))) return undefined;
  const tz = rideTimeZone(bookingDates, listing);
  const to = partsInZone(Number(toMs), tz);
  if (!to) return undefined;
  const from = fromMs && Number.isFinite(Number(fromMs)) ? partsInZone(Number(fromMs), tz) : null;
  return {
    month: MONTHS[to.m - 1],
    fromDay: from?.d,
    toDay: to.d,
    plusDays: Number(days) > 0 ? Math.round(Number(days)) : from ? Math.max(1, wallDaysBetween(from, to)) : undefined,
  };
}

/** The trip-confirmed and request-declined calendars: the trip's real days and the guest's letter. */
export function tripCalendarFor(bookingDates: Dates, listing: Listing, guestName?: string | null): SceneCalendar | undefined {
  const start = tripWallDate(bookingDates, 'start', listing);
  if (!start) return undefined;
  const end = tripWallDate(bookingDates, 'end', listing) || start;
  const letter = Array.from(String(guestName || '').trim())[0];
  return { grid: tripGrid(start, end), initial: letter ? letter.toUpperCase() : undefined };
}

/** Puts the real month and days into a scene's SVG. Scenes without a calendar come back unchanged. */
export function withSceneCalendar(html: string, cal?: SceneCalendar): string {
  if (!cal) return html;
  const month = (clean(cal.month) ?? cal.grid?.month ?? null)?.toUpperCase().slice(0, 3);
  const from = clean(cal.fromDay);
  const to = clean(cal.toDay);
  let out = html;
  if (cal.grid) out = withTripGrid(out, cal.grid);
  if (cal.initial) out = out.replace(/(font-size="18"[^>]*>)[^<]{1,2}(<\/text>)/, `$1${escapeText(cal.initial)}$2`);
  if (cal.plusDays && cal.plusDays > 0) out = out.replace(/>\+\d+ days?</g, `>+${cal.plusDays} day${cal.plusDays === 1 ? '' : 's'}<`);
  if (month) out = out.replace(/>(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)<\/text>/g, `>${month}</text>`);
  if (from) out = out.replace(/(<g class="[a-z]+-old">\s*<text[^>]*>)\d{1,2}(<\/text>)/g, `$1${from}$2`);
  if (to) out = out.replace(/(<g class="[a-z]+-new">\s*<text[^>]*>)\d{1,2}(<\/text>)/g, `$1${to}$2`);
  return out;
}

function escapeText(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
}

const CELL =
  /(<rect class=")(?:[a-z]+-day)?(")((?: style="[^"]*")?)( x="[^"]*" y="[^"]*" width="14" height="24" rx="5" fill=")#[0-9A-Fa-f]+("\/><text [^>]*?fill=")#[0-9A-Fa-f]+(">)\d+(<\/text>)/g;

/** Writes a real two-week grid into the 14 day cells; lit days keep the scene's pop-in. */
function withTripGrid(html: string, grid: TripGrid): string {
  const dayClass = /class="([a-z]+-day)"/.exec(html)?.[1];
  if (!dayClass) return html;
  let i = 0;
  let lit = 0;
  return html.replace(CELL, (_m, a, b, style, c, d, e, f) => {
    const cell = grid.cells[i++];
    if (!cell) return _m;
    const delay = cell.on ? ` style="animation-delay:${(0.5 + 0.2 * lit++).toFixed(2)}s"` : style;
    return `${a}${cell.on ? dayClass : ''}${b}${delay}${c}${cell.on ? '#3AAFA9' : '#DEF2F1'}${d}${cell.on ? '#FEFFFF' : '#5E7175'}${e}${cell.day}${f}`;
  });
}
