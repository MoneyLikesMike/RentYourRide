import type { BookingDto } from '../api/bookings';
import type { MeUser } from '../api/users';
import { tripNumber } from './tripsList';

const UPCOMING = new Set([
  'confirmed',
  'checkin_pending',
  'active',
  'extended',
  'extension_pending',
  'extension_declined',
  'checkout_pending',
  'pending_host',
  'awaiting_verification',
]);

export type CrispSessionPayload = {
  nickname: string;
  email: string;
  phone: string | null;
  avatarUrl: string | null;
  signature: string | null;
  segments: string[];
  data: Record<string, string>;
};

function tripStartMs(booking: BookingDto): number {
  const raw = booking.bookingDates?.start ?? booking.startAt ?? booking.startDate;
  if (raw == null || raw === '') return 0;
  const n = typeof raw === 'number' ? raw : Date.parse(String(raw));
  return Number.isFinite(n) ? n : 0;
}

function formatTripRange(booking: BookingDto): string {
  const start = booking.bookingDates?.start ?? booking.startAt ?? booking.startDate;
  const end = booking.bookingDates?.end ?? booking.endAt ?? booking.endDate;
  const fmt = (raw: string | number | null | undefined) => {
    if (raw == null || raw === '') return '';
    const d = new Date(typeof raw === 'number' ? raw : String(raw));
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-CA', {
      month: 'short',
      day: 'numeric',
      timeZone: 'America/Winnipeg',
    });
  };
  const a = fmt(start as string | number | null | undefined);
  const b = fmt(end as string | number | null | undefined);
  if (a && b) return `${a}–${b.replace(/^[A-Za-z]+ /, '')}`;
  return a || b || '';
}

function nextTripLabel(bookings: BookingDto[]): string | null {
  const upcoming = bookings
    .filter((b) => UPCOMING.has(String(b.status || '')))
    .sort((a, b) => tripStartMs(a) - tripStartMs(b));
  const trip = upcoming[0];
  if (!trip) return null;
  const snap = trip.listingSnapshot as { title?: string; year?: number; make?: string; model?: string } | undefined;
  const car =
    snap?.title ||
    [snap?.year, snap?.make, snap?.model].filter(Boolean).join(' ') ||
    (typeof trip.listingTitle === 'string' ? trip.listingTitle : '') ||
    'Trip';
  const range = formatTripRange(trip);
  return range
    ? `${tripNumber(trip.id)} · ${range} · ${car}`
    : `${tripNumber(trip.id)} · ${car}`;
}

function adminMemberUrl(userId: string): string {
  const host =
    typeof window !== 'undefined' && window.location.hostname.includes('fedev')
      ? 'https://admindev.rentyourride.ca'
      : 'https://admin.rentyourride.ca';
  return `${host}/members/${userId}`;
}

export function buildCrispSession(input: {
  me: MeUser;
  bookings: BookingDto[];
  payoutsEnabled?: boolean | null;
  signature?: string | null;
}): CrispSessionPayload {
  const { me, bookings, payoutsEnabled, signature } = input;
  const nickname =
    me.fullName?.trim() ||
    [me.firstName, me.lastName].filter(Boolean).join(' ').trim() ||
    me.email;
  const isHost = bookings.some((b) => b.hostUserId === me.id);
  const licenceOk = !!me.licenseVerified;
  const segments = [
    isHost ? 'host' : 'guest',
    licenceOk ? 'licence-verified' : 'licence-pending',
  ];
  if (payoutsEnabled === false) segments.push('payouts-paused');

  const licence =
    me.licenseVerificationStatus ||
    (licenceOk ? 'verified' : 'pending');
  const payouts =
    payoutsEnabled === false
      ? 'paused'
      : payoutsEnabled === true
        ? 'enabled'
        : 'unknown';
  const nextTrip = nextTripLabel(bookings);

  const data: Record<string, string> = {
    ryr_user_id: me.id,
    role: isHost ? 'host' : 'guest',
    licence: String(licence),
    payouts,
    admin: adminMemberUrl(me.id),
  };
  if (nextTrip) data.next_trip = nextTrip;

  return {
    nickname,
    email: me.email,
    phone: me.phone || null,
    avatarUrl: me.avatarUrl || null,
    signature: signature || null,
    segments,
    data,
  };
}
