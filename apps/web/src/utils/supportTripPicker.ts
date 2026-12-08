import type { BookingDto } from '../api/bookings';
import { formatTripRangeShort } from './tripLocalDate';

const SIXTY_DAYS_MS = 60 * 24 * 60 * 60 * 1000;
const PRIMARY_MAX = 6;

export function bookingEndMs(booking: BookingDto): number {
  const dates = booking.bookingDates as
    | { end?: number | string; endDate?: string }
    | undefined;
  const raw = dates?.end ?? dates?.endDate ?? 0;
  const n = typeof raw === 'number' ? raw : Date.parse(String(raw));
  return Number.isFinite(n) ? n : 0;
}

export function bookingStartMs(booking: BookingDto): number {
  const dates = booking.bookingDates as
    | { start?: number | string; startDate?: string }
    | undefined;
  const raw = dates?.start ?? dates?.startDate ?? 0;
  const n = typeof raw === 'number' ? raw : Date.parse(String(raw));
  return Number.isFinite(n) ? n : 0;
}

/** Active, upcoming, or ended within the last 60 days. */
export function isCurrentOrRecentTrip(booking: BookingDto, now = Date.now()): boolean {
  const end = bookingEndMs(booking);
  const start = bookingStartMs(booking);
  const anchor = end || start;
  if (!anchor) return false;
  if (anchor >= now) return true;
  return now - anchor <= SIXTY_DAYS_MS;
}

export function tripCarLabel(booking: BookingDto): string {
  const snap = booking.listingSnapshot as
    | {
        title?: string;
        year?: string | number;
        make?: string;
        model?: string;
        vehicleData?: { year?: string | number; make?: string; model?: string };
      }
    | undefined;
  const year = snap?.year ?? snap?.vehicleData?.year;
  const make = snap?.make ?? snap?.vehicleData?.make;
  const model = snap?.model ?? snap?.vehicleData?.model;
  const built = [year, make, model].filter(Boolean).join(' ').trim();
  if (built) return built;
  if (snap?.title?.trim()) return snap.title.trim();
  if (typeof booking.listingTitle === 'string' && booking.listingTitle.trim()) {
    return booking.listingTitle.trim();
  }
  return 'Your trip';
}

export function tripRoleLabel(
  booking: BookingDto,
  userId: string | null | undefined,
): 'Guest' | 'Host' {
  const uid = userId ? String(userId) : '';
  if (uid && booking.hostUserId && String(booking.hostUserId) === uid) return 'Host';
  if (uid && booking.guestUserId && String(booking.guestUserId) === uid) return 'Guest';
  // Host bookings from listBookings('host') often omit matching when id missing —
  // prefer Host when the listing snapshot looks host-owned and guest id differs.
  if (uid && booking.guestUserId && String(booking.guestUserId) !== uid) return 'Host';
  return 'Guest';
}

export function supportTripLabel(
  booking: BookingDto,
  userId: string | null | undefined,
): string {
  const car = tripCarLabel(booking);
  const dates =
    formatTripRangeShort(booking.bookingDates, booking.listingSnapshot) || 'Dates TBD';
  const role = tripRoleLabel(booking, userId);
  return `${car} · ${dates} · ${role}`;
}

export function partitionSupportTrips(
  bookings: BookingDto[],
  now = Date.now(),
): { primary: BookingDto[]; rest: BookingDto[] } {
  const byId = new Map<string, BookingDto>();
  for (const b of bookings) {
    if (b?.id) byId.set(String(b.id), b);
  }
  const recent = [...byId.values()]
    .filter((b) => isCurrentOrRecentTrip(b, now))
    .sort((a, b) => bookingEndMs(b) - bookingEndMs(a) || bookingStartMs(b) - bookingStartMs(a));
  return {
    primary: recent.slice(0, PRIMARY_MAX),
    rest: recent.slice(PRIMARY_MAX),
  };
}
