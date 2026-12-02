export type ReplySample = {
  status: string;
  createdAtMs: number;
  updatedAtMs: number;
  lifecycle: Record<string, unknown> | null;
};

const HOUR_MS = 60 * 60 * 1000;
const ANSWERED = new Set([
  'declined',
  'confirmed',
  'checkin_pending',
  'active',
  'extension_pending',
  'extended',
  'extension_declined',
  'checkout_pending',
  'completed',
]);

function numberOrNull(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Milliseconds from the request reaching the host to their accept or decline. */
export function replyDurationMs(sample: ReplySample): number | null {
  if (!ANSWERED.has(sample.status)) return null;
  const life = sample.lifecycle || {};
  const answeredAt =
    numberOrNull(life.acceptedAt) ||
    numberOrNull(life.declinedAt) ||
    (sample.status === 'declined' ? sample.updatedAtMs : null);
  if (answeredAt == null) return null;
  const requestedAt = numberOrNull(life.sentToHostAt) || sample.createdAtMs;
  const delta = answeredAt - requestedAt;
  if (!Number.isFinite(delta) || delta <= 0) return null;
  return delta;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/** "an hour", "3 hours", "a day". Null until there are 3 answered requests. */
export function friendlyHostReplyTime(samples: ReplySample[]): string | null {
  const durations = samples
    .slice(0, 20)
    .map(replyDurationMs)
    .filter((ms): ms is number => ms != null);
  if (durations.length < 3) return null;
  const hours = median(durations) / HOUR_MS;
  if (hours <= 1.5) return 'an hour';
  if (hours < 24) return `${Math.max(2, Math.round(hours))} hours`;
  const days = Math.max(1, Math.round(hours / 24));
  return days === 1 ? 'a day' : `${days} days`;
}
