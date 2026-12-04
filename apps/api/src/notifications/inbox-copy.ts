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

/**
 * Inbox car label from a listing title or "year make model".
 * Never splits on brackets — "Section 3 QA Ride (late cancel)" stays intact.
 * Only shortens clear year/make/model strings without parentheses: "2019 Ford Escape" → "Escape".
 */
export function shortVehicleName(vehicle: string): string {
  const raw = String(vehicle || '').trim();
  if (!raw) return 'ride';
  if (/[()]/.test(raw)) return raw;
  const yearMakeModel = raw.match(/^(\d{4})\s+(\S+)\s+(.+)$/);
  if (yearMakeModel) {
    const model = yearMakeModel[3].trim();
    const bits = model.split(/\s+/).filter(Boolean);
    return bits[bits.length - 1] || model;
  }
  return raw;
}

/** Prefer listing title; otherwise year/make/model. Safe for inbox short names. */
export function vehicleDisplayName(opts: {
  title?: string | null;
  year?: string | number | null;
  make?: string | null;
  model?: string | null;
}): string {
  const title = String(opts.title || '').trim();
  if (title) return shortVehicleName(title);
  const ymm = [opts.year, opts.make, opts.model]
    .map((p) => String(p ?? '').trim())
    .filter(Boolean)
    .join(' ');
  return shortVehicleName(ymm);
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
