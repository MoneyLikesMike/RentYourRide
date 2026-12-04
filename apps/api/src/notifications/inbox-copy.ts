/** Short inbox date: "Dec 3". */
export function shortInboxDate(ms: number, tz = 'America/Winnipeg'): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  return new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

/** Trip range for inbox one-liners: "Dec 3 – 5" or "Dec 3 – Jan 2". */
export function shortInboxTripRange(
  startMs: number,
  endMs: number,
  tz = 'America/Winnipeg',
): string {
  const start = shortInboxDate(startMs, tz);
  const end = shortInboxDate(endMs, tz);
  if (!start) return end;
  if (!end || start === end) return start;
  const startMonth = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short' }).format(
    new Date(startMs),
  );
  const endDay = new Intl.DateTimeFormat('en-US', { timeZone: tz, day: 'numeric' }).format(
    new Date(endMs),
  );
  const endMonth = new Intl.DateTimeFormat('en-US', { timeZone: tz, month: 'short' }).format(
    new Date(endMs),
  );
  if (startMonth === endMonth) return `${start} – ${endDay}`;
  return `${start} – ${end}`;
}

/** Prefer model ("Escape") over a long listing title. */
export function shortVehicleName(vehicle: string): string {
  const raw = String(vehicle || '').trim();
  if (!raw) return 'ride';
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return raw;
  // Drop year / make when present: "2019 Ford Escape" → "Escape"
  const year = /^\d{4}$/.test(parts[0] || '') ? 1 : 0;
  if (parts.length - year >= 2) return parts[parts.length - 1];
  return parts[parts.length - 1];
}

/** One-line inbox body: "Walk cancelled · Escape · Dec 3 – 5". */
export function inboxTripLine(action: string, vehicle: string, range: string): string {
  const bits = [action.trim(), shortVehicleName(vehicle), range.trim()].filter(Boolean);
  return bits.join(' · ');
}

export function moneyLabel(cents: number): string {
  const n = Number(cents) || 0;
  return `$${(n / 100).toFixed(2)}`;
}
