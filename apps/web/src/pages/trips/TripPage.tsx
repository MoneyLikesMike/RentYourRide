import { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { getBooking, markGuestNoShow, submitAfterTripCharges } from '../../api/bookings';
import { ApiError } from '../../api/http';
import { useAuth } from '../../auth/AuthContext';
import { Button, PageShell, Skeleton, StateScreen, useToast } from '../../components/ui';
import { trackEvent } from '../../utils/analytics';
import { guestReturned, isClosedNoShow, withLifecycle, WAITING, type Trip } from '../../utils/tripsList';
import AgreementPage from './AgreementPage';
import { GuestActive, GuestClosed, GuestDeclined, GuestExpired, GuestPast, GuestUpcoming, GuestWaiting } from './GuestTrip';
import { HostClosed, HostDetails, HostRequest } from './HostTrip';
import PhotoFlowPage from './PhotoFlowPage';
import {
  AcceptedDialog,
  acceptRequest,
  CancelDialog,
  DeclineDialog,
  ExtendDialog,
  ExtensionResultDialog,
  GuestChargesDialog,
  GuestReviewDialog,
  HostExtensionDialog,
  HostReviewDialog,
  InspectionDialog,
  NoShowDialog,
  PhotosDialog,
  ReceiptDialog,
  ReportDialog,
} from './TripActions';

const PAGE_ACTIONS = new Set(['check-in', 'check-out', 'agreement']);
const GUEST_DIALOGS = new Set(['extend', 'extension', 'cancel', 'review', 'charges', 'photos', 'receipt']);
const HOST_DIALOGS = new Set(['extension', 'cancel', 'review', 'decline', 'accepted', 'report', 'inspection', 'photos', 'receipt']);
const LIVE = ['active', 'extended', 'extension_pending', 'extension_declined', 'checkout_pending'];

function extensionOutcome(booking: Trip): 'approved' | 'declined' | null {
  const ext: Record<string, any> = booking.extension || {};
  if (booking.status === 'extension_declined' || ext.status === 'declined') return 'declined';
  if (ext.status === 'approved' || booking.extensionApprovedByHost || booking.tripExtended) return 'approved';
  return null;
}

function seenKey(booking: Trip, outcome: string): string {
  const ext: Record<string, any> = booking.extension || {};
  return `ryr_ext_seen_v1:${booking.id}:${outcome}:${ext.newEndMs || ext.respondedAt || ''}`;
}

export default function TripPage() {
  const { bookingId = '', action } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { isAuthenticated, user } = useAuth();
  const [booking, setBooking] = useState<Trip | null>(null);
  const [error, setError] = useState<'missing' | 'failed' | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState('');
  const [noShowOpen, setNoShowOpen] = useState(false);
  const [noShowBusy, setNoShowBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const tripHref = `/profile/trips/${encodeURIComponent(bookingId)}`;

  const load = useCallback(async (): Promise<Trip | null> => {
    try {
      const row = await getBooking(bookingId);
      const trip = withLifecycle([row])[0] || null;
      setBooking(trip);
      setError(null);
      return trip;
    } catch (err) {
      setError(err instanceof ApiError && [400, 403, 404].includes(err.status) ? 'missing' : 'failed');
      return null;
    }
  }, [bookingId]);

  useEffect(() => {
    if (isAuthenticated && bookingId) load();
  }, [isAuthenticated, bookingId, load]);

  const viewer: 'guest' | 'host' = booking && user?.id && String(booking.hostUserId) === String(user.id) ? 'host' : 'guest';

  // A new extension answer opens once from the trip page.
  useEffect(() => {
    if (!booking || action || viewer !== 'guest' || !LIVE.includes(String(booking.status))) return;
    const outcome = extensionOutcome(booking);
    if (!outcome) return;
    const key = seenKey(booking, outcome);
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, '1');
    } catch {
      return;
    }
    navigate(`${tripHref}/extension?outcome=${outcome}`, { state: { fromTrip: true } });
  }, [booking, action, viewer, navigate, tripHref]);

  // Seeing the answer from the extension page (or straight after checkout) counts as seen, so closing doesn't replay it.
  useEffect(() => {
    if (!booking || action !== 'extension' || viewer !== 'guest') return;
    const outcome = extensionOutcome(booking);
    if (!outcome) return;
    try {
      localStorage.setItem(seenKey(booking, outcome), '1');
    } catch {
      /* private mode */
    }
  }, [booking, action, viewer]);

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />;
  }

  if (error === 'missing') {
    return (
      <PageShell width="center" pageBg="page">
        <StateScreen illustration="notFound" title="We couldn't find this trip" text="It may have been removed, or it belongs to another account." actions={<Button href="/profile/trips">See your trips</Button>} card />
      </PageShell>
    );
  }
  if (error === 'failed' && !booking) {
    return (
      <PageShell width="center" pageBg="page">
        <StateScreen illustration="somethingWrong" title="Something went wrong" text="We couldn't load this trip." actions={<Button onClick={() => load()}>Try again</Button>} card />
      </PageShell>
    );
  }
  if (!booking) {
    return (
      <PageShell width="content" pageBg="headerStrip">
        <div className="trip-page">
          <Skeleton height={280} radius={24} />
          <Skeleton height={140} radius={24} />
          <Skeleton height={140} radius={24} />
        </div>
      </PageShell>
    );
  }

  const status = String(booking.status || '');

  if (action && PAGE_ACTIONS.has(action)) {
    if (action === 'agreement') return <AgreementPage booking={booking} viewer={viewer} />;
    return <PhotoFlowPage key={`${action}-${viewer}`} booking={booking} viewer={viewer} kind={action as 'check-in' | 'check-out'} reload={load} />;
  }

  const allowed = viewer === 'host' ? HOST_DIALOGS : GUEST_DIALOGS;
  if (action && !allowed.has(action)) return <Navigate to={tripHref} replace />;

  const close = () => {
    if ((location.state as { fromTrip?: boolean } | null)?.fromTrip) navigate(-1);
    else navigate(tripHref, { replace: true });
  };
  const changed = () => {
    load();
  };

  const onAccept = async () => {
    setAccepting(true);
    setAcceptError('');
    try {
      await acceptRequest(booking);
      await load();
      navigate(`${tripHref}/accepted`, { replace: true });
    } catch (err) {
      setAcceptError(err instanceof Error && err.message ? err.message : 'Could not accept this request.');
    } finally {
      setAccepting(false);
    }
  };

  const onNoShow = async () => {
    setNoShowBusy(true);
    try {
      await markGuestNoShow(booking.id);
      trackEvent('guest_no_show');
      setNoShowOpen(false);
      toast.show('Marked as a no-show');
      await load();
    } catch (err) {
      toast.show(err instanceof Error && err.message ? err.message : 'Could not mark as a no-show.', 'error');
    } finally {
      setNoShowBusy(false);
    }
  };

  const onCloseTrip = async () => {
    setClosing(true);
    try {
      await submitAfterTripCharges(booking.id, []);
      trackEvent('after_trip_charges_sent', { count: 0 });
      toast.show('Trip closed');
      await load();
    } catch (err) {
      toast.show(err instanceof Error && err.message ? err.message : 'Could not close this trip.', 'error');
    } finally {
      setClosing(false);
    }
  };

  // The page under the dialog.
  let page: JSX.Element;
  if (viewer === 'host') {
    const closed = ['cancelled', 'declined'].includes(status) || isClosedNoShow(booking);
    if (status === 'pending_host' && action !== 'accepted') page = <HostRequest booking={booking} onAccept={onAccept} accepting={accepting} error={acceptError} />;
    else if (closed && action !== 'decline') page = <HostClosed booking={booking} />;
    else page = <HostDetails booking={booking} onNoShow={() => setNoShowOpen(true)} onCloseTrip={onCloseTrip} closing={closing} />;
  } else if (WAITING.has(status)) page = <GuestWaiting booking={booking} />;
  else if (status === 'declined') page = <GuestDeclined booking={booking} />;
  else if (status === 'cancelled' && String(booking.cancelReason || '') === 'reply_timeout') page = <GuestExpired booking={booking} />;
  else if (status === 'cancelled' || isClosedNoShow(booking)) page = <GuestClosed booking={booking} />;
  else if (['confirmed', 'checkin_pending'].includes(status)) page = <GuestUpcoming booking={booking} />;
  else if (LIVE.includes(status) && !guestReturned(booking)) page = <GuestActive booking={booking} />;
  else page = <GuestPast booking={booking} />;

  const dialogProps = { booking, onClose: close, onChanged: changed };
  let dialog: JSX.Element | null = null;
  switch (action) {
    case 'extend':
      dialog = <ExtendDialog {...dialogProps} />;
      break;
    case 'extension': {
      if (viewer === 'host') dialog = <HostExtensionDialog {...dialogProps} />;
      else {
        const param = params.get('outcome');
        const outcome = param === 'requested' || param === 'approved' || param === 'declined' ? param : extensionOutcome(booking);
        // Straight from checkout (booked while still on the trip): the numbers ride on the link.
        const num = (key: string) => {
          const n = Number(params.get(key));
          return Number.isFinite(n) && n > 0 ? n : undefined;
        };
        const shown = { days: num('days'), amount: num('amount'), newEndMs: num('newEndMs'), prevEndMs: num('prevEndMs') };
        dialog = outcome ? <ExtensionResultDialog booking={booking} outcome={outcome} onClose={close} shown={shown} /> : <ExtendDialog {...dialogProps} />;
      }
      break;
    }
    case 'cancel':
      dialog = <CancelDialog {...dialogProps} viewer={viewer} />;
      break;
    case 'review':
      dialog = viewer === 'host' ? <HostReviewDialog {...dialogProps} /> : <GuestReviewDialog {...dialogProps} />;
      break;
    case 'charges':
      dialog = <GuestChargesDialog {...dialogProps} />;
      break;
    case 'photos':
      dialog = <PhotosDialog {...dialogProps} />;
      break;
    case 'receipt':
      dialog = <ReceiptDialog {...dialogProps} />;
      break;
    case 'accepted':
      dialog = <AcceptedDialog {...dialogProps} />;
      break;
    case 'decline':
      dialog = <DeclineDialog {...dialogProps} />;
      break;
    case 'report':
      dialog = <ReportDialog {...dialogProps} />;
      break;
    case 'inspection':
      dialog = <InspectionDialog {...dialogProps} />;
      break;
    default:
      dialog = null;
  }

  return (
    <>
      {page}
      {dialog}
      {noShowOpen ? <NoShowDialog booking={booking} onClose={() => setNoShowOpen(false)} onConfirm={onNoShow} busy={noShowBusy} /> : null}
    </>
  );
}
