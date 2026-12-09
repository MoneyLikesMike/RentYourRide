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

export function formatWinnipegDateTime(
  value: string | number | Date | null | undefined,
): string {
  if (value == null || value === '') return '—';
  const d =
    typeof value === 'number'
      ? new Date(value)
      : value instanceof Date
        ? value
        : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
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

export function formatWinnipegDate(
  value: string | number | Date | null | undefined,
): string {
  if (value == null || value === '') return '—';
  const d =
    typeof value === 'number'
      ? new Date(value)
      : value instanceof Date
        ? value
        : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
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
  if (value == null || value === '') return '—';
  const d =
    typeof value === 'number'
      ? new Date(value)
      : value instanceof Date
        ? value
        : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return formatAmPm(
    d.toLocaleTimeString('en-CA', {
      timeZone: WINNIPEG,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }),
  );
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