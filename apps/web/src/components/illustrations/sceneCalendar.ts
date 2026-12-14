/** The calendar on the extension scenes ships with placeholder text (NOV 29 → 30). */
export type SceneCalendar = {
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

/** Puts the real month and days into a scene's SVG. Scenes without a calendar come back unchanged. */
export function withSceneCalendar(html: string, cal?: SceneCalendar): string {
  if (!cal) return html;
  const month = clean(cal.month)?.toUpperCase().slice(0, 3);
  const from = clean(cal.fromDay);
  const to = clean(cal.toDay);
  let out = html;
  if (month) out = out.replace(/>(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)<\/text>/g, `>${month}</text>`);
  if (from) out = out.replace(/(<g class="[a-z]+-old">\s*<text[^>]*>)\d{1,2}(<\/text>)/g, `$1${from}$2`);
  if (to) out = out.replace(/(<g class="[a-z]+-new">\s*<text[^>]*>)\d{1,2}(<\/text>)/g, `$1${to}$2`);
  return out;
}
