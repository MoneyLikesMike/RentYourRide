export type AvailabilityRange = { start?: string; end?: string };

/**
 * Host calendar payload for the mobile app: the host's manual blocks only, as
 * { start, end } millisecond timestamps. Bookings are never included here (the
 * public detail DTO carries manual blocks plus bookings for guests).
 *
 * Always returns an object, with an empty list when nothing is blocked. The
 * old app trusts `calendarData` over `availability`, so a missing or null value
 * lets a stale cached calendar bring removed blocks back on the next save.
 */
export function hostCalendarData(
  availability: AvailabilityRange[] | null | undefined,
): { blockedRanges: Array<{ start: number; end: number }> } {
  const blockedRanges: Array<{ start: number; end: number }> = [];
  for (const range of Array.isArray(availability) ? availability : []) {
    if (!range?.start || !range?.end) continue;
    const start = Date.parse(range.start);
    const end = Date.parse(range.end);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    blockedRanges.push({ start, end });
  }
  return { blockedRanges };
}
