/**
 * Daily kilometre allowance as shown to guests: "200 km/day", or "Unlimited km".
 * Stored values vary ("200 km", "200 km a day", "unlimited"), so this normalises them.
 */
export function formatDailyKm(raw?: string | null): string {
  const text = String(raw ?? '');
  if (/unlimited/i.test(text)) return 'Unlimited km';
  const n = Number(text.replace(/[^\d]/g, ''));
  return n ? `${n} km/day` : '';
}
