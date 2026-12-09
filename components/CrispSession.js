import { useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { useUserProfile } from '../context/UserProfileContext';
import {
  configureCrisp,
  identifyCrispUser,
  resetCrispSession,
} from '../services/crispChat';
import { getMe } from '../services/usersApi';
import { listBookings } from '../services/bookingsApi';
import { apiFetch } from '../services/apiClient';
import { getApiBaseUrl } from '../constants/api';

function tripNumber(id) {
  const hex = String(id || '')
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 4)
    .toUpperCase();
  return `RYR-${hex || '0000'}`;
}

function formatRange(booking) {
  const start = booking?.bookingDates?.start ?? booking?.startAt;
  const end = booking?.bookingDates?.end ?? booking?.endAt;
  const fmt = (raw) => {
    if (raw == null || raw === '') return '';
    const d = new Date(typeof raw === 'number' ? raw : String(raw));
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-CA', {
      month: 'short',
      day: 'numeric',
      timeZone: 'America/Winnipeg',
    });
  };
  const a = fmt(start);
  const b = fmt(end);
  if (a && b) return `${a}–${b.replace(/^[A-Za-z]+ /, '')}`;
  return a || b || '';
}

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

function nextTripLabel(bookings) {
  const upcoming = (Array.isArray(bookings) ? bookings : [])
    .filter((b) => UPCOMING.has(String(b?.status || '')))
    .sort((a, b) => {
      const as = Date.parse(String(a?.bookingDates?.start || a?.startAt || 0)) || 0;
      const bs = Date.parse(String(b?.bookingDates?.start || b?.startAt || 0)) || 0;
      return as - bs;
    });
  const trip = upcoming[0];
  if (!trip) return null;
  const snap = trip.listingSnapshot || {};
  const car =
    snap.title ||
    [snap.year, snap.make, snap.model].filter(Boolean).join(' ') ||
    trip.listingTitle ||
    'Trip';
  const range = formatRange(trip);
  return range ? `${tripNumber(trip.id)} · ${range} · ${car}` : `${tripNumber(trip.id)} · ${car}`;
}

function adminMemberUrl(userId) {
  let base = '';
  try {
    base = String(getApiBaseUrl() || '');
  } catch {
    base = '';
  }
  const host = base.includes('bedev')
    ? 'https://admindev.rentyourride.ca'
    : 'https://admin.rentyourride.ca';
  return `${host}/members/${userId}`;
}

async function fetchCrispSignature() {
  try {
    return await apiFetch('/v1/users/me/crisp-signature', { method: 'GET' });
  } catch {
    return { email: null, signature: null };
  }
}

/**
 * Identifies signed-in users with Crisp (§11 session data) and resets on logout.
 * Does NOT call configureCrisp on mount — that native call has crashed TF cold starts.
 * Configure happens lazily when the user opens Help / Contact Us chat, or here after identify needs it.
 *
 * A3b: ship with the next app build — not in the current TestFlight.
 */
export default function CrispSession() {
  const { isReady, isAuthenticated, user } = useAuth();
  const { firstName, lastName, photoUri } = useUserProfile();
  const hadSessionRef = useRef(false);

  useEffect(() => {
    if (!isReady) return;

    if (isAuthenticated && user) {
      hadSessionRef.current = true;
      let cancelled = false;
      (async () => {
        const nickname =
          [firstName, lastName].map((s) => (s ?? '').trim()).filter(Boolean).join(' ') ||
          [user.firstName, user.lastName].map((s) => (s ?? '').trim()).filter(Boolean).join(' ');

        let me = null;
        let guest = [];
        let host = [];
        let signature = null;
        try {
          [me, guest, host, signature] = await Promise.all([
            getMe().catch(() => null),
            listBookings('guest').catch(() => []),
            listBookings('host').catch(() => []),
            fetchCrispSignature().then((r) => r?.signature || null).catch(() => null),
          ]);
        } catch {
          /* best-effort */
        }
        if (cancelled) return;

        const bookings = [...(guest || []), ...(host || [])];
        const isHost = bookings.some((b) => b?.hostUserId === user.id) || (host || []).length > 0;
        const licenceOk = !!(me?.licenseVerified ?? user.licenseVerified);
        const segments = [
          'mobile-app',
          isHost ? 'host' : 'guest',
          licenceOk ? 'licence-verified' : 'licence-pending',
        ];
        const nextTrip = nextTripLabel(bookings);
        const data = {
          ryr_user_id: user.id,
          role: isHost ? 'host' : 'guest',
          licence: me?.licenseVerificationStatus || (licenceOk ? 'verified' : 'pending'),
          payouts: 'unknown',
          admin: adminMemberUrl(user.id),
        };
        if (nextTrip) data.next_trip = nextTrip;

        configureCrisp();
        identifyCrispUser({
          id: user.id,
          email: me?.email || user.email,
          nickname,
          phone: me?.phone || user.phone || null,
          avatarUrl: photoUri || me?.avatarUrl || null,
          signature,
          segments,
          data,
        });
      })();
      return () => {
        cancelled = true;
      };
    }

    if (hadSessionRef.current) {
      hadSessionRef.current = false;
      resetCrispSession();
    }
  }, [
    isReady,
    isAuthenticated,
    user?.id,
    user?.email,
    user?.firstName,
    user?.lastName,
    user?.phone,
    user?.licenseVerified,
    firstName,
    lastName,
    photoUri,
  ]);

  return null;
}
