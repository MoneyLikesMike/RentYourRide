import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBookings } from '../../api/bookings';
import { POLICY_COPY } from '../../constants/rentalPolicy.generated';
import { QrCard } from '../../components/trips/PhoneHandoff';
import { ReceiptLines, type ReceiptLine } from '../../components/trips/parts';
import {
  FactRow,
  IconLine,
  LinkRow,
  PersonCard,
  PhotoStrip,
  StatusChip,
  TripCardBox,
  TripHero,
  TripLayout,
  useIsDesktop,
  useNow,
} from '../../components/trips/TripUi';
import {
  Button,
  CalendarIcon,
  CameraIcon,
  CheckIcon,
  DocumentIcon,
  FuelIcon,
  GaugeIcon,
  HelpIcon,
  KeyIcon,
  MessageIcon,
  PinIcon,
  SparkleIcon,
  TruckIcon,
  WarningIcon,
} from '../../components/ui';
import { formatAddressLine } from '../../utils/formatAddress';
import { getHostEarningsBreakdown, hostAfterTripDollars, hostAfterTripRows, hostCancellationEarnings, hostNoShowEarnings } from '../../utils/hostBookingEarnings';
import { calendarFit, extraRows, guestFirstName, guestStats, hostEarnLines, hostQuote, verifiedChips } from '../../utils/hostTripCopy';
import { earningPartRows, earningPartsServiceFee } from '../../utils/hostEarningParts';
import { bookingServiceFeeRate, serviceFeeOfDailyRateDetail } from '../../utils/serviceFeeRateLabel';
import { tripWallDate, tripWallMoment } from '../../utils/tripLocalDate';
import { moneyLabel, photoList, tripCharge } from '../../utils/tripMoney';
import { openTripHelp, useMessageTrip } from '../../utils/tripActions';
import { HostLateCard } from '../../components/trips/ReturnStates';
import { returnState } from '../../utils/returnState';
import {
  displayTitle,
  formatReplyLeft,
  hostCheckInChip,
  isClosedNoShow,
  isPastTrip,
  modelName,
  openTripNote,
  replyRemainingMs,
  returnWasDue,
  mergedNote,
  tripNumber,
  tripPhoto,
  tripZone,
  withLifecycle,
  type Trip,
} from '../../utils/tripsList';
import { atLabel, tripRange } from './GuestTrip';

const STARTED = ['active', 'extended', 'extension_pending', 'extension_declined', 'checkout_pending', 'completed'];

function base(booking: Trip) {
  return `/profile/trips/${encodeURIComponent(booking.id)}`;
}

/** The host's other bookings, for the calendar check and the guest's history with this host. */
export function useHostBookings(): Trip[] {
  const [rows, setRows] = useState<Trip[]>([]);
  useEffect(() => {
    let live = true;
    listBookings('host')
      .then((r) => live && setRows(withLifecycle(r)))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return rows;
}

function extraIcon(label: string) {
  const key = label.toLowerCase();
  if (key.includes('fuel')) return <FuelIcon size={18} />;
  if (key.includes('km') || key.includes('kilomet')) return <GaugeIcon size={18} />;
  if (key.includes('deliver')) return <TruckIcon size={18} />;
  return <SparkleIcon size={18} />;
}

function GuestBlock({ booking, others, onMessage, busy, showMessage = true }: {
  booking: Trip;
  others: Trip[];
  onMessage: () => void;
  busy: boolean;
  showMessage?: boolean;
}) {
  const stats = guestStats(booking, others);
  const chips = verifiedChips(booking);
  const meta = [
    stats.rating ? `★ ${stats.rating}` : '',
    stats.trips ? `${stats.trips} trip${stats.trips === 1 ? '' : 's'} as a guest` : '',
  ].filter(Boolean).join(' · ') || 'New guest';
  const quote = hostQuote(booking, others);
  return (
    <>
      <PersonCard
        name={guestFirstName(booking)}
        role={meta}
        photo={booking.guestPhotoUri as string | undefined}
        href={booking.guestUserId ? `/u/${encodeURIComponent(booking.guestUserId)}` : undefined}
        action={
          showMessage ? (
            <Button variant="secondary" size="sm" onClick={onMessage} loading={busy} icon={<MessageIcon size={16} />}>
              Message
            </Button>
          ) : null
        }
      />
      {chips.length ? (
        <div className="trip-verified">
          {chips.map((c) => (
            <span key={c} className="trip-chip trip-chip--mint">
              <CheckIcon size={12} /> {c}
            </span>
          ))}
        </div>
      ) : null}
      {booking.introMessage ? <p className="trip-quote">“{String(booking.introMessage)}”</p> : null}
      {quote ? (
        <div className="trip-hostsay">
          <p className="trip-hostsay__label">What hosts say</p>
          <p className="trip-quote">“{quote}”</p>
        </div>
      ) : null}
    </>
  );
}

// ─── Booking request ───────────────────────────────────────────────────────────

export function HostRequest({ booking, onAccept, accepting, error }: {
  booking: Trip;
  onAccept: () => void;
  accepting: boolean;
  error: string;
}) {
  const now = useNow();
  const others = useHostBookings();
  const message = useMessageTrip(booking.id);
  const guest = guestFirstName(booking);
  const left = replyRemainingMs(booking, now);
  const urgent = left != null && left < 3600000;
  const earned = hostEarnLines(booking);
  const fit = calendarFit(booking, others);
  const pickup = tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot);
  const dropoff = tripWallMoment(booking.bookingDates, 'end', booking.listingSnapshot);
  const pickupClock = String(booking.bookingDates?.startTime || '').trim() || pickup?.time || '';
  const returnClock = String(booking.bookingDates?.endTime || '').trim() || dropoff?.time || '';
  const pricing: Record<string, any> = booking.pricing || {};
  const deliveryFee = Number(pricing.selectedDeliveryFee || pricing.deliveryFee || 0);
  const rows = extraRows(booking);
  const navigate = useNavigate();
  const tripBase = base(booking);
  const ring = left != null ? Math.max(0, Math.min(1, left / (8 * 3600000))) : 1;

  const main = (
    <>
      <div className="trip-request-head">
        <StatusChip label="New" tone="yellow" />
        <h1 className="trip-page__h1">Booking request</h1>
      </div>
      <TripCardBox>
        <GuestBlock booking={booking} others={others} onMessage={message.open} busy={message.busy} />
      </TripCardBox>

      <TripCardBox
        title="The trip"
        action={<span className={`trip-fit trip-fit--${fit.kind}`}>{fit.kind === 'conflict' ? 'Conflict' : fit.kind === 'turnover' ? 'Same-day turnover' : 'Fits your calendar'}</span>}
      >
        <p className="trip-body trip-body--strong">{`${earned.days} day${earned.days === 1 ? '' : 's'}`}</p>
        <dl className="trip-facts">
          <FactRow
            label="Pickup"
            value={pickup ? `${pickup.weekday}, ${pickup.monthShort} ${pickup.d}${pickupClock ? ` at ${pickupClock}` : ''}` : 'Pickup time'}
            detail={
              booking.deliveryEnabled
                ? `Delivered to ${formatAddressLine(booking.dropoffAddress) || 'the guest'}`
                : formatAddressLine(booking.pickupAddress || booking.listingSnapshot?.pickupAddress) || 'Pickup at your ride'
            }
          />
          <FactRow
            label="Return"
            value={dropoff ? `${dropoff.weekday}, ${dropoff.monthShort} ${dropoff.d}${returnClock ? ` at ${returnClock}` : ''}` : 'Return time'}
            detail={booking.deliveryEnabled ? `You pick it up from ${guest} at the same address` : 'Same spot'}
          />
        </dl>
        {booking.deliveryEnabled ? (
          <p className="trip-body">
            {deliveryFee > 0
              ? `Delivery both ways. You drop it off and pick it up. ${guest} pays the $${deliveryFee.toFixed(2)} delivery fee.`
              : 'Delivery both ways. You drop it off and pick it up.'}
          </p>
        ) : null}
        <p className={`trip-fitline trip-fitline--${fit.kind}`}>
          {fit.kind === 'conflict' ? <WarningIcon size={16} /> : <CalendarIcon size={16} />} {fit.text}
        </p>
      </TripCardBox>

      {rows.length ? (
        <TripCardBox title={`Extras ${guest} added`}>
          {rows.map((r) => (
            <IconLine key={r.label} icon={extraIcon(r.label)} title={r.label} detail={r.note} />
          ))}
        </TripCardBox>
      ) : null}
    </>
  );

  const aside = (
    <TripCardBox className="trip-reply">
      <div className={`trip-ring${urgent ? ' trip-ring--urgent' : ''}`} style={{ ['--p' as string]: ring }}>
        <span>{left != null && left > 0 ? `Reply in ${formatReplyLeft(left)}` : 'Reply now'}</span>
      </div>
      <p className="trip-muted">{`If you don't reply, the request is cancelled and ${guest} isn't charged.`}</p>
      <div className="trip-reply__ride">
        {tripPhoto(booking) ? <img src={tripPhoto(booking)!} alt="" /> : <span className="trip-photo--empty" aria-hidden />}
        <span>
          <b>{displayTitle(booking)}</b>
          <span className="trip-muted">{tripRange(booking)}</span>
        </span>
      </div>
      <ReceiptLines
        lines={earned.lines.map((l) => ({ label: l.label, detail: l.detail, amount: l.amount }))}
        total={{ label: <>You earn <span className="trip-muted">Paid out when the trip ends</span></>, amount: moneyLabel(earned.net) }}
      />
      {error ? <p className="trip-error" role="alert">{error}</p> : null}
      <div className="trip-reply__actions">
        <Button variant="secondary" onClick={() => navigate(`${tripBase}/decline`, { state: { fromTrip: true } })}>
          Decline
        </Button>
        <Button onClick={onAccept} loading={accepting} disabled={fit.kind === 'conflict'}>
          Accept
        </Button>
      </div>
      <p className="trip-muted trip-center">Accepting means you agree to the rental agreement for this trip.</p>
    </TripCardBox>
  );

  return <TripLayout back="/profile/trips?role=host" backLabel="Requests and trips" main={main} aside={aside} />;
}

// ─── Booking details: confirmed, active, returned, completed ───────────────────

function chipFor(booking: Trip, now: number): { label: string; tone: 'mint' | 'yellow' | 'grey' } {
  const status = booking.status;
  if (status === 'checkout_pending') return { label: 'Returned · inspect', tone: 'yellow' };
  if (returnWasDue(booking, now)) return { label: openTripNote(booking), tone: 'yellow' };
  if (status === 'completed') return { label: 'Completed', tone: 'mint' };
  const startMs = Number(booking.bookingDates?.start);
  if (['confirmed', 'checkin_pending'].includes(status) && startMs && startMs < now) return { label: 'Pickup passed', tone: 'yellow' };
  // Same rule as the app: only while the host's check-in is still open (2 hours from the trip start).
  // A trip that went ahead without it, or has readings saved, is simply in progress.
  if (['active', 'extended', 'extension_declined'].includes(status) && !booking.hostCheckedInAt && hostCheckInChip(booking, now)) {
    return { label: 'Check-in not finished', tone: 'yellow' };
  }
  if (status === 'checkin_pending') return { label: 'Check-in', tone: 'mint' };
  if (['active', 'extended', 'extension_pending', 'extension_declined'].includes(status)) return { label: 'In progress', tone: 'mint' };
  const start = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
  if (start && startMs) {
    const days = Math.ceil((startMs - now) / 86400000);
    if (days <= 0) return { label: 'Confirmed · today', tone: 'mint' };
    if (days === 1) return { label: 'Confirmed · tomorrow', tone: 'mint' };
    return { label: `Confirmed · in ${days} days`, tone: 'mint' };
  }
  return { label: 'Confirmed', tone: 'mint' };
}

function handover(booking: Trip, which: 'start' | 'end', zone: string): { title: string; note: string } {
  const booked = (which === 'end' ? booking.bookingDates?.endTime : booking.bookingDates?.startTime) || '';
  const ms =
    which === 'end'
      ? booking.guestReturnReadings?.at || booking.hostReturnReadings?.at || booking.guestCheckedOutAt
      : booking.guestCheckInReadings?.at || booking.hostCheckInReadings?.at || booking.tripStartedAt || booking.checkInCompletedAt;
  const actual = atLabel(ms, zone);
  if (!actual) {
    const w = tripWallMoment(booking.bookingDates, which, booking.listingSnapshot);
    return { title: w ? `${w.weekday}, ${w.monthShort} ${w.d}${booked ? ` at ${booked}` : ''}` : '', note: '' };
  }
  return { title: actual, note: booked ? `Booked for ${booked}` : '' };
}

function tripPayoutLine(booking: Trip, zone: string): string {
  const schedule: Record<string, any> | undefined = booking.hostPayoutSchedule;
  const day = (ms: unknown) => atLabel(ms, zone).split(' at ')[0];
  if (schedule?.mode === 'sent') return schedule.sentAt ? `Sent ${day(schedule.sentAt)}` : 'Sent';
  if (schedule?.mode === 'held') {
    return schedule.releaseBy
      ? `Held while we look at a breakdown report. Sent by ${day(schedule.releaseBy)} at the latest.`
      : 'Held while we look at a breakdown report.';
  }
  if (schedule?.heldUntilEnd) {
    return schedule.releaseBy
      ? `Scheduled for ${day(schedule.releaseBy)}. Sent sooner if the guest returns the ride first.`
      : 'Scheduled for the return time. Sent sooner if the guest returns the ride first.';
  }
  if (schedule?.mode === 'pending') return 'Pending: finish payout setup';
  if (schedule?.mode === 'long' && schedule.nextDueAt) {
    return `Next part: ${moneyLabel(Number(schedule.nextAmountCents) / 100)} on ${day(schedule.nextDueAt)} · Week ${schedule.week} of ${schedule.weeks}`;
  }
  if (booking.status !== 'completed') return 'Paid out the day after the trip ends';
  const at = Number(booking.hostTransferredAt);
  if (!booking.hostTransferId && !(at > 0)) return 'Pending: finish payout setup';
  return at > 0 ? `Sent ${day(at)}` : 'Sent';
}

export function HostDetails({ booking, onNoShow, onCloseTrip, closing }: {
  booking: Trip;
  onNoShow: () => void;
  onCloseTrip: () => void;
  closing: boolean;
}) {
  const now = useNow();
  const desktop = useIsDesktop();
  const others = useHostBookings();
  const message = useMessageTrip(booking.id);
  const guest = guestFirstName(booking);
  const zone = tripZone(booking);
  const tripBase = base(booking);
  const ride = modelName(booking) || displayTitle(booking);
  const status = booking.status;
  const returned = status === 'checkout_pending';
  const overdue = !returned && returnWasDue(booking, now);
  // After the grace period, new-terms trips only (design/redesign/09-return-states).
  const retState = returned ? null : returnState(booking, now);
  const retLate = retState?.kind === 'late' ? retState : null;
  const returnedAtMs = Number(booking.hostCheckoutTripEndedAt) || Number(booking.guestCheckedOutAt) || Number(booking.bookingDates?.end) || 0;
  const chargeWindowOpen = !returnedAtMs || now <= returnedAtMs + 86400000;
  const chip = chipFor(booking, now);
  const started = STARTED.includes(status);
  const startMs = Number(booking.bookingDates?.start);
  const endMs = Number(booking.bookingDates?.end);
  const waitingOnGuest = ['confirmed', 'checkin_pending'].includes(status);
  const pickupPassed = waitingOnGuest && Number.isFinite(startMs) && startMs < now;
  const beforeEnd = Number.isFinite(endMs) ? now < endMs : !overdue;
  const noShowReady = pickupPassed && now >= startMs + 3600000;
  const canStartCheckIn = waitingOnGuest && beforeEnd;
  const hostPhotos = photoList(booking.hostCheckInPhotos);
  const finishCheckIn = !overdue && !hostPhotos.length && ['active', 'extended', 'extension_declined'].includes(status);
  const pickupClock = booking.bookingDates?.startTime || 'the pickup time';
  const extras = extraRows(booking);
  const earnings = getHostEarningsBreakdown(booking);
  const priced = tripCharge(booking);
  const chargeRows = hostAfterTripRows(booking);
  const youEarn = earnings.net + hostAfterTripDollars(booking);
  const start = handover(booking, 'start', zone);
  const end = handover(booking, 'end', zone);
  const sameSpot = !booking.dropoffAddress || formatAddressLine(booking.dropoffAddress) === formatAddressLine(booking.pickupAddress);
  const checkInPhotos = photoList(booking.guestCheckInPhotos).length ? photoList(booking.guestCheckInPhotos) : hostPhotos;
  const returnPhotos = photoList(booking.guestReturnPhotos).length ? photoList(booking.guestReturnPhotos) : photoList(booking.hostReturnPhotos);
  const past = isPastTrip(booking);
  const hostBlocked = started || Boolean(booking.hostTransferId);
  const reviewDone = Boolean(booking.hostReviewSubmittedAt || booking.hostReview);
  const charges: Record<string, any> | undefined = booking.afterTripCharges;
  const windowOpen = status === 'checkout_pending' || (status === 'completed' && !charges);

  const partRows = earningPartRows(booking, priced.discountKind);
  const earningLines: ReceiptLine[] = [
    ...(partRows ?? [
      { label: `$${Number(priced.rate).toFixed(0)} × ${priced.days} day${priced.days === 1 ? '' : 's'}`, amount: moneyLabel(priced.base) },
      ...(priced.savings > 0 ? [{ label: `${priced.discountKind} discount`, amount: `−${moneyLabel(priced.savings)}` }] : []),
    ]),
    {
      label: 'Service fee',
      detail: serviceFeeOfDailyRateDetail(bookingServiceFeeRate(booking)),
      amount: `−${moneyLabel(earningPartsServiceFee(booking) ?? earnings.serviceFee)}`,
    },
    ...(Array.isArray(booking.extras) ? (booking.extras as Array<Record<string, any>>) : [])
      .filter((e) => Number(e.amount) > 0)
      .map((e, i) => ({ label: e.label || e.name || 'Extra', detail: i === 0 ? 'Extras are paid to you in full' : undefined, amount: moneyLabel(e.amount) })),
  ];

  const hostAction = (() => {
    if (canStartCheckIn || finishCheckIn) {
      return desktop ? null : (
        <Button href={`${tripBase}/check-in`} icon={<CameraIcon size={18} />}>
          {finishCheckIn ? 'Finish check-in' : 'Start check-in'}
        </Button>
      );
    }
    return null;
  })();

  const main = (
    <>
      <TripHero media={false} alt={ride}>
        <div className="trip-hero__chips">
          <StatusChip label={chip.label} tone={chip.tone} />
          <span className="trip-muted">Trip #{tripNumber(booking)}</span>
        </div>
        <h1 className="trip-hero__title">{`${guest}’s trip`}</h1>
        <p className="trip-hero__meta">{`${ride} · ${tripRange(booking)}`}</p>
      </TripHero>

      {returned ? (
        <TripCardBox tone="yellow" title={`${guest} returned your ${ride}`}>
          <p className="trip-muted">
            {chargeWindowOpen
              ? `Check the readings and photos, then choose what to charge. You have ${POLICY_COPY.chargeWindowLabel} from the return. If the guest returned late, the late-return charge is pre-filled when you close the trip. It’s only charged if you send it.`
              : 'The 24-hour window for after-trip charges has closed. Nothing was charged.'}
          </p>
          <Button href={`${tripBase}/inspection`} variant={chargeWindowOpen ? 'primary' : 'secondary'}>
            {chargeWindowOpen ? 'Inspect the return' : 'See the return'}
          </Button>
        </TripCardBox>
      ) : null}

      {retLate ? (
        <>
          <HostLateCard
            guest={guest}
            ride={ride}
            state={retLate}
            onMessage={message.open}
            messageBusy={message.busy}
            onSupport={() => openTripHelp(booking.id, `${guest} has not returned the ride`)}
          />
          <div className="trip-reply__actions">
            <Button variant="secondary" onClick={message.open} loading={message.busy}>
              {`Message ${guest}`}
            </Button>
            <Button onClick={onCloseTrip} loading={closing}>
              Close trip
            </Button>
          </div>
        </>
      ) : overdue ? (
        <TripCardBox tone="warn" title={openTripNote(booking)}>
          <p className="trip-muted">{`If the ride is back, close the trip. You can still add after-trip charges within ${POLICY_COPY.chargeWindowLabel} of the return. If the guest returned late, the late-return charge is pre-filled when you close the trip. It’s only charged if you send it.`}</p>
          <Button onClick={onCloseTrip} loading={closing}>
            Close this trip
          </Button>
        </TripCardBox>
      ) : null}

      {booking.status === 'extension_pending' ? (
        <TripCardBox tone="yellow" title={`${guest} asked for more time`}>
          <Button href={`${tripBase}/extension`}>See the request</Button>
        </TripCardBox>
      ) : null}

      <TripCardBox>
        <GuestBlock booking={booking} others={others} onMessage={message.open} busy={message.busy} />
      </TripCardBox>

      <TripCardBox title="Handover">
        <dl className="trip-facts">
          <FactRow label="Pickup" value={start.title} detail={[start.note, formatAddressLine(booking.pickupAddress) || 'At your pickup spot'].filter(Boolean).join(' · ')} />
          <FactRow label="Return" value={end.title} detail={[end.note, sameSpot ? 'Same spot' : formatAddressLine(booking.dropoffAddress)].filter(Boolean).join(' · ')} />
        </dl>
        {started || past || overdue ? null : (
          <p className="trip-note">
            {pickupPassed
              ? noShowReady
                ? `${guest} has not checked in.`
                : `Waiting for ${guest} · pickup was at ${pickupClock}`
              : `On the day, you and ${guest} do check-in together: photos, agreement, keys. It takes about 5 minutes.${desktop ? ' Open the trip on your phone to start.' : ''}`}
          </p>
        )}
      </TripCardBox>

      {extras.length ? (
        <TripCardBox title={`Extras ${guest} added`}>
          {extras.map((r) => (
            <IconLine key={r.label} icon={extraIcon(r.label)} title={r.label} detail={r.note} />
          ))}
        </TripCardBox>
      ) : null}

      {checkInPhotos.length || returnPhotos.length ? (
        <TripCardBox title="Photos">
          <PhotoStrip title="Check-in" photos={checkInPhotos} />
          <PhotoStrip title="Return" photos={returnPhotos} />
        </TripCardBox>
      ) : null}

      <TripCardBox title="More">
        <div className="trip-list">
          <LinkRow icon={<CalendarIcon size={18} />} title="Ride calendar" detail={`${tripRange(booking)} blocked for this trip`} href={`/profile/edit-ride/${encodeURIComponent(booking.listingId)}`} />
          <LinkRow
            icon={<DocumentIcon size={18} />}
            title="Rental agreement"
            detail={started ? 'Signed at check-in' : 'Signed when the guest checks in'}
            href={`${tripBase}/agreement`}
          />
          {past && !reviewDone && status === 'completed' ? (
            <LinkRow icon={<KeyIcon size={18} />} title={`Review ${guest}`} detail="Reviews are shared when you both have reviewed" href={`${tripBase}/review`} state={{ fromTrip: true }} />
          ) : null}
          <LinkRow icon={<HelpIcon size={18} />} title="Get help" detail="Questions about this booking" onClick={() => openTripHelp(booking.id)} />
          {started ? (
            <LinkRow icon={<WarningIcon size={18} />} title="Report an issue" detail="Damage, fuel, cleaning or a late return" href={`${tripBase}/report`} state={{ fromTrip: true }} />
          ) : null}
          {windowOpen && status === 'completed' ? (
            <LinkRow icon={<PinIcon size={18} />} title="After-trip charges" detail="Within 24 hours of the return" href={`${tripBase}/inspection`} state={{ fromTrip: true }} />
          ) : null}
        </div>
      </TripCardBox>

      <div className="trip-endrow">
        {hostAction}
        {noShowReady ? (
          <Button variant="secondary" onClick={onNoShow}>
            Guest didn't show up
          </Button>
        ) : null}
      </div>
      {booking.status === 'pending_host' || overdue || pickupPassed || returned || past ? null : hostBlocked ? (
        <button type="button" className="trip-inline-link trip-muted" onClick={() => openTripHelp(booking.id, `Need to end this trip early (${displayTitle(booking)})`)}>
          Need to end this trip early? Message us
        </button>
      ) : (
        <Button variant="danger" href={`${tripBase}/cancel`}>
          Cancel this booking
        </Button>
      )}
    </>
  );

  const aside = (
    <>
      {desktop && (canStartCheckIn || finishCheckIn) ? (
        <QrCard title={finishCheckIn ? 'Finish check-in on your phone' : 'Check in on your phone'} text="8 photos with the guest at pickup" path={`${tripBase}/check-in`} />
      ) : null}
      <TripCardBox title="Your earnings">
        <ReceiptLines lines={earningLines} />
        <p className="trip-muted">{tripPayoutLine(booking, zone)}</p>
        {chargeRows.length ? (
          <div className="trip-charges-block">
            <p className="trip-charges-block__title">After-trip charges</p>
            <ReceiptLines lines={chargeRows.map((r) => ({ label: r.label, amount: moneyLabel(r.amount) }))} />
          </div>
        ) : null}
        <div className="trip-grandtotal">
          <span>You earn</span>
          <span>{moneyLabel(youEarn)}</span>
        </div>
        <Button variant="link" href="/hosting/payouts">
          Payout details
        </Button>
      </TripCardBox>
    </>
  );

  return <TripLayout back="/profile/trips?role=host" backLabel="Requests and trips" main={main} aside={aside} />;
}

// ─── Closed (host view): cancelled, declined, no-show ──────────────────────────

export function HostClosed({ booking }: { booking: Trip }) {
  const guest = guestFirstName(booking);
  const zone = tripZone(booking);
  const status = String(booking.status || '').toLowerCase();
  const noShow = isClosedNoShow(booking);
  const declined = status === 'declined';
  const who = String(booking.cancelledBy || booking.cancelledByRole || '').toLowerCase();
  const date = atLabel(booking.cancelledAt || booking.declinedAt, zone).split(' at ')[0];
  const earnings = noShow ? hostNoShowEarnings(booking) : hostCancellationEarnings(booking);
  const expired = String(booking.cancelReason || '') === 'reply_timeout';
  const mergedText = mergedNote(booking);
  const happened = mergedText
    ? mergedText
    : noShow
    ? "Guest didn't show up"
    : expired
      ? "Request expired · you didn't reply in time"
      : declined
        ? `You declined · ${guest} wasn't charged`
        : who === 'host'
          ? `You cancelled${date ? ` on ${date}` : ''}`
          : `${guest} cancelled${date ? ` on ${date}` : ''}`;
  const noPayout = mergedText
    ? `No separate payout · see Trip #${String(booking.mergedInto?.tripNumber || '').replace(/^RYR-/, '')}`
    : declined ? 'No payout · You declined' : who === 'host' ? 'No payout · You cancelled' : `No payout · ${guest} cancelled`;

  const main = (
    <>
      <TripHero media={false} alt={displayTitle(booking)}>
        <div className="trip-hero__chips">
          <StatusChip label={mergedText ? 'Moved to extension' : noShow ? 'No-show' : expired ? 'Expired' : declined ? 'Declined' : 'Cancelled'} tone="grey" />
        </div>
        <h1 className="trip-hero__title">{`${guest}’s trip`}</h1>
        <p className="trip-hero__meta">{`${displayTitle(booking)} · ${tripRange(booking)} · Trip #${tripNumber(booking)}`}</p>
      </TripHero>
      <TripCardBox>
        <p className="trip-body trip-body--strong">{happened}</p>
      </TripCardBox>
      <TripCardBox title="Earnings">
        {earnings.payout > 0 ? (
          <>
            <ReceiptLines lines={earnings.lines.map((l) => ({ label: l.label, detail: l.detail, amount: l.amount }))} />
            {noShow && booking.hostTransferId ? (
              <p className="trip-muted">{atLabel(booking.hostTransferredAt, zone) ? `Paid out ${atLabel(booking.hostTransferredAt, zone).split(' at ')[0]}` : 'Paid out'}</p>
            ) : null}
          </>
        ) : (
          <p className="trip-body trip-body--strong">{noPayout}</p>
        )}
      </TripCardBox>
      <TripCardBox>
        <PersonCard
          name={guest}
          role="Guest"
          photo={booking.guestPhotoUri as string | undefined}
          href={booking.guestUserId ? `/u/${encodeURIComponent(booking.guestUserId)}` : undefined}
        />
        <div className="trip-list">
          <LinkRow icon={<HelpIcon size={18} />} title="Get help with this trip" detail="Charges, damage or something left behind" onClick={() => openTripHelp(booking.id)} />
        </div>
      </TripCardBox>
    </>
  );
  return <TripLayout back="/profile/trips?role=host" backLabel="Requests and trips" main={main} />;
}
