const WINNIPEG = 'America/Winnipeg';

export function tripNumberFromId(bookingId: string): string {
  const compact = String(bookingId || '').replace(/-/g, '');
  return compact ? `RYR-${compact.slice(0, 4).toUpperCase()}` : '';
}

export function formatMoney(
  amountCents: number | null | undefined,
  opts?: { fromDollars?: boolean },
): string {
  const cents = opts?.fromDollars
    ? Math.round((amountCents ?? 0) * 100)
    : Math.round(amountCents ?? 0);
  const negative = cents < 0;
  const abs = Math.abs(cents);
  const dollars = abs / 100;
  const formatted = dollars.toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return negative ? `-$${formatted}` : `$${formatted}`;
}

export function formatMoneyDollars(dollars: number | null | undefined): string {
  if (dollars == null || !Number.isFinite(dollars)) return '$0.00';
  const negative = dollars < 0;
  const formatted = Math.abs(dollars).toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return negative ? `-$${formatted}` : `$${formatted}`;
}

function toDate(value: string | number | Date | null | undefined): Date | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const trimmed = String(value).trim();
  if (/^\d{10,13}$/.test(trimmed)) {
    const n = Number(trimmed);
    const ms = trimmed.length <= 10 ? n * 1000 : n;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(trimmed);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatWinnipegDateTime(
  value: string | number | Date | null | undefined,
): string {
  const d = toDate(value);
  if (!d) return '—';
  const datePart = d.toLocaleDateString('en-CA', {
    timeZone: WINNIPEG,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const timePart = formatAmPm(
    d.toLocaleTimeString('en-CA', {
      timeZone: WINNIPEG,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }),
  );
  return `${datePart} · ${timePart}`;
}

function formatAmPm(timePart: string): string {
  return timePart
    .replace(/\u202f/g, ' ')
    .replace(/\s*a\.?\s*m\.?/i, ' AM')
    .replace(/\s*p\.?\s*m\.?/i, ' PM')
    .replace(/\s+/g, ' ')
    .trim();
}

/** A calendar day (YYYY-MM-DD) stays on that day. Other values use Winnipeg. */
export function formatCalendarDate(
  value: string | number | Date | null | undefined,
): string {
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (match) {
      const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
      return d.toLocaleDateString('en-CA', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  return formatWinnipegDate(value);
}

export function formatWinnipegDate(
  value: string | number | Date | null | undefined,
): string {
  const d = toDate(value);
  if (!d) return '—';
  return d.toLocaleDateString('en-CA', {
    timeZone: WINNIPEG,
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatWinnipegTimeShort(
  value: string | number | Date | null | undefined,
): string {
  const d = toDate(value);
  if (!d) return '—';
  return formatAmPm(
    d.toLocaleTimeString('en-CA', {
      timeZone: WINNIPEG,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }),
  );
}

/** Time only when the event is today (Winnipeg); otherwise "Mon D · h:mm AM". */
export function formatActivityWhen(
  value: string | number | Date | null | undefined,
): string {
  const d = toDate(value);
  if (!d) return '—';
  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: WINNIPEG });
  const dayKey = d.toLocaleDateString('en-CA', { timeZone: WINNIPEG });
  const time = formatWinnipegTimeShort(d);
  if (dayKey === todayKey) return time;
  const datePart = d.toLocaleDateString('en-CA', {
    timeZone: WINNIPEG,
    month: 'short',
    day: 'numeric',
  });
  return `${datePart} · ${time}`;
}

export function formatKpiDelta(
  metric: {
    delta: number | null;
    deltaPct: number | null;
    previous: number | null;
  },
  opts?: { moneyCents?: boolean },
): string {
  if (metric.delta == null && metric.deltaPct == null) {
    return '';
  }
  const parts: string[] = [];
  if (metric.deltaPct != null) {
    const sign = metric.deltaPct > 0 ? '+' : '';
    parts.push(`${sign}${metric.deltaPct}% vs previous period`);
  } else if (metric.delta != null && metric.delta !== 0) {
    const sign = metric.delta > 0 ? '+' : '';
    if (opts?.moneyCents) {
      parts.push(`${sign}${formatMoney(metric.delta)} vs previous period`);
    } else {
      parts.push(`${sign}${metric.delta} vs previous period`);
    }
  } else if (metric.delta === 0) {
    parts.push('No change vs previous period');
  }
  return parts.join('');
}