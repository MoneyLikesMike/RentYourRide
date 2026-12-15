import { Link } from 'react-router-dom';
import { POLICY_COPY } from '../../constants/rentalPolicy.generated';
import { Frame, HostDeclinedScreen, RequestExpiredScreen, Timeline } from '../../components/checkout/ResultScreens';
import { QrCard } from '../../components/trips/PhoneHandoff';
import { LateOptions, ReturnCard, ReturnRide } from '../../components/trips/ReturnStates';
import { returnState } from '../../utils/returnState';
import Scene from '../../components/trips/Scene';
import { ReceiptLines, type ReceiptLine } from '../../components/trips/parts';
import {
  FactRow,
  IconLine,
  LinkRow,
  PersonCard,
  PhotoStrip,
  QuickActions,
  StatusChip,
  TripCardBox,
  TripHero,
  TripLayout,
  useIsDesktop,
  useNow,
} from '../../components/trips/TripUi';
import {
  Button,
  CameraIcon,
  CardIcon,
  ClockIcon,
  DocumentIcon,
  FuelIcon,
  GaugeIcon,
  HelpIcon,
  KeyIcon,
  MapIcon,
  MessageIcon,
  NavigationIcon,
  PencilIcon,
  PlusIcon,
  ReceiptIcon,
  SparkleIcon,
  StarIcon,
} from '../../components/ui';
import { directionsHref, formatAddressLine } from '../../utils/formatAddress';
import { formatReturnClock, formatTripRangeShort, tripWallDate, tripWallMoment } from '../../utils/tripLocalDate';
import {
  afterTripGuestLines,
  cardLast4,
  cardName,
  extraLines,
  FUEL_LABEL,
  guestTripLines,
  includedKm,
  includedLine,
  kmRate,
  mergedReading,
  moneyLabel,
  photoList,
  tripExtras,
} from '../../utils/tripMoney';
import { openTripHelp, useMessageTrip } from '../../utils/tripActions';
import {
  checkInOpensAt,
  displayTitle,
  formatAgo,
  formatMoney,
  formatReplyLeft,
  isCheckInOpen,
  isClosedNoShow,
  isPickupToday,
  modelName,
  personName,
  replyRemainingMs,
  tripEndMs,
  mergedNote,
  tripNumber,
  tripPhoto,
  tripZone,
  type Trip,
} from '../../utils/tripsList';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Weekday, month, day and clock of an instant in the ride's zone. */
export function whenParts(ms: number, timeZone: string) {
  const d = new Date(ms);
  const get = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone, ...o }).format(d);
  return {
    weekday: get({ weekday: 'short' }),
    monthShort: get({ month: 'short' }),
    day: get({ day: 'numeric' }),
    time: get({ hour: 'numeric', minute: '2-digit' }),
  };
}

/** "Nov 27 at 10:04 AM" in the ride's zone, or '' when unknown. */
export function atLabel(value: unknown, timeZone: string, style: 'at' | 'comma' = 'at'): string {
  const ms = typeof value === 'string' && Number.isNaN(Number(value)) ? Date.parse(value) : Number(value);
  if (!Number.isFinite(ms) || ms <= 0) return '';
  const w = whenParts(ms, timeZone);
  return style === 'comma' ? `${w.monthShort} ${w.day}, ${w.time}` : `${w.monthShort} ${w.day} at ${w.time}`;
}

/** The booked pickup or return, "Nov 27 at 10:00 AM". */
export function bookedAt(booking: Trip, which: 'start' | 'end'): string {
  const wall = tripWallDate(booking.bookingDates, which, booking.listingSnapshot);
  if (!wall) return '';
  const time = (which === 'end' ? booking.bookingDates?.endTime : booking.bookingDates?.startTime) || '';
  const day = `${MONTHS[wall.m - 1]} ${wall.d}`;
  return time ? `${day} at ${time}` : day;
}

export function tripRange(booking: Trip): string {
  const start = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
  const end = tripWallDate(booking.bookingDates, 'end', booking.listingSnapshot);
  if (!start || !end) return '';
  if (start.y === end.y && start.m === end.m) return `${MONTHS[start.m - 1]} ${start.d} – ${end.d}`;
  return `${MONTHS[start.m - 1]} ${start.d} – ${MONTHS[end.m - 1]} ${end.d}`;
}

export function pickupAddress(booking: Trip): string {
  return formatAddressLine(booking.pickupAddress || booking.listingSnapshot?.pickupAddress);
}

function hostMeta(booking: Trip): string {
  const snap: Record<string, any> = booking.listingSnapshot || {};
  const rating = Number(snap.hostRating ?? snap.rating);
  const trips = Number(snap.hostTripCount ?? snap.hostTrips ?? snap.tripCount);
  return [
    Number.isFinite(rating) && rating > 0 ? `★ ${rating.toFixed(1)}` : '',
    Number.isFinite(trips) && trips > 0 ? `${trips} trip${trips === 1 ? '' : 's'}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

function base(booking: Trip) {
  return `/profile/trips/${encodeURIComponent(booking.id)}`;
}

function extrasIcon(label: string) {
  if (label === 'Prepaid fuel') return <FuelIcon size={18} />;
  if (label === 'Unlimited kilometres') return <GaugeIcon size={18} />;
  return <SparkleIcon size={18} />;
}

/** Trip rows, then the extras the guest paid for. */
function paidLines(booking: Trip): ReceiptLine[] {
  return [...guestTripLines(booking).lines, ...extraLines(booking)].map((l) => ({ label: l.label, amount: l.amount }));
}

function useTripCommon(booking: Trip) {
  const message = useMessageTrip(booking.id);
  const host = personName(booking, 'host');
  return { message, host, title: displayTitle(booking), photo: tripPhoto(booking), no: tripNumber(booking), zone: tripZone(booking) };
}

// ─── Waiting: pending_host / awaiting_verification ─────────────────────────────

export function GuestWaiting({ booking }: { booking: Trip }) {
  const { message, host, title } = useTripCommon(booking);
  const now = useNow();
  const saved = booking.status === 'awaiting_verification';
  const held = Number(booking.pricing?.grandTotal);
  const left = replyRemainingMs(booking, now);
  const start = tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot);
  const sentAgo = formatAgo(now - Number(booking.createdAt || now));
  const range = formatTripRangeShort(booking.bookingDates, booking.listingSnapshot);
  const cancel = (
    <Button variant="secondary" href={`${base(booking)}/cancel`}>
      Cancel request
    </Button>
  );

  if (saved) {
    return (
      <Frame
        title="Request saved"
        text={`Your request goes to ${host} as soon as your licence is approved. Nothing else to do.`}
        actions={
          <>
            <Button href="/verify-licence">See your licence check</Button>
            {cancel}
          </>
        }
      >
        <div className="trip-waiting">
          <p className="trip-waiting__head">
            {title} · {range}
          </p>
          <Timeline
            tone="amber"
            steps={[
              { title: 'Request saved', sub: sentAgo ? `${sentAgo} ago` : 'Just now', state: 'done' },
              { title: 'Checking your licence', sub: 'We’ll notify you when it’s done.', state: 'now' },
              { title: `Sent to ${host}`, sub: 'Automatically, the moment you’re approved.', state: 'next' },
            ]}
          />
          {Number.isFinite(held) && held > 0 ? (
            <p className="trip-waiting__note">{`$${held.toFixed(2)} held · you're only charged if ${host} accepts`}</p>
          ) : null}
        </div>
      </Frame>
    );
  }

  return (
    <Frame
      art="requestSent"
      title={`Waiting for ${host}`}
      text={left != null && left > 0 ? `${formatReplyLeft(left)} left to reply. We’ll email and notify you.` : 'Your host still has time to reply'}
      actions={
        <>
          <Button onClick={message.open} loading={message.busy} icon={<MessageIcon size={18} />}>
            Message {host}
          </Button>
          {cancel}
        </>
      }
    >
      <div className="trip-waiting">
        <p className="trip-waiting__head">
          {title} · {range}
          {pickupAddress(booking) ? ` · ${pickupAddress(booking)}` : ''}
        </p>
        <Timeline
          steps={[
            { title: 'Request sent', sub: sentAgo ? `${sentAgo} ago` : 'Just now', state: 'done' },
            { title: `${host} is reviewing it`, sub: 'They have up to 8 hours to reply.', state: 'now' },
            { title: 'You’re booked', sub: 'Your trip shows up in Trips.', state: 'next' },
            { title: `Check in on ${start ? `${start.monthShort} ${start.d}` : 'pickup day'}`, sub: 'With photos and the agreement.', state: 'next' },
          ]}
        />
        {Number.isFinite(held) && held > 0 ? (
          <p className="trip-waiting__note">{`$${held.toFixed(2)} held · you're only charged if ${host} accepts`}</p>
        ) : null}
      </div>
    </Frame>
  );
}

export function GuestDeclined({ booking }: { booking: Trip }) {
  return <HostDeclinedScreen findHref="/find-your-car" hostName={personName(booking, 'host')} />;
}

export function GuestExpired({ booking }: { booking: Trip }) {
  return (
    <RequestExpiredScreen
      requestAgainHref={`/find-your-car/${encodeURIComponent(booking.listingId)}`}
      findHref="/find-your-car"
      hostName={personName(booking, 'host')}
    />
  );
}

// ─── Upcoming: confirmed / checkin_pending ─────────────────────────────────────

function startHeadline(booking: Trip, now: number): string {
  const wall = tripWallDate(booking.bookingDates, 'start', booking.listingSnapshot);
  if (!wall) return 'Your trip is confirmed';
  const clock = String(booking.bookingDates?.startTime || '').trim() || tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot)?.time || '';
  if (isPickupToday(booking, now) && clock) return `Your trip starts today at ${clock}`;
  return `Your trip starts ${MONTHS[wall.m - 1]} ${wall.d}`;
}

function daysAway(booking: Trip, now: number): string {
  const start = Number(booking.bookingDates?.start);
  if (!Number.isFinite(start) || start <= now) return '';
  if (isPickupToday(booking, now)) return 'Today';
  const days = Math.ceil((start - now) / 86400000);
  return days === 1 ? 'Tomorrow' : `Starts in ${days} days`;
}

export function GuestUpcoming({ booking }: { booking: Trip }) {
  const { message, host, title, photo, no, zone } = useTripCommon(booking);
  const now = useNow();
  const desktop = useIsDesktop();
  const startMs = Number(booking.bookingDates?.start);
  const pickupPassed = Number.isFinite(startMs) && now > startMs;
  const open = isCheckInOpen(booking, now);
  const opensAt = checkInOpensAt(booking);
  const start = tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot);
  const end = tripWallMoment(booking.bookingDates, 'end', booking.listingSnapshot);
  const pickup = pickupAddress(booking);
  const delivered = booking.deliveryEnabled && booking.dropoffAddress ? formatAddressLine(booking.dropoffAddress) : '';
  const where = delivered || pickup;
  const pickupClock = booking.bookingDates?.startTime || start?.time || '';
  const freeUntilMs = Number.isFinite(startMs) ? startMs - 86400000 : null;
  const free = freeUntilMs ? whenParts(freeUntilMs, zone) : null;
  const daily = Number(booking.pricing?.pricePerDay);
  const dayPrice = Number.isFinite(daily) ? (Math.abs(daily - Math.round(daily)) < 0.001 ? `$${Math.round(daily)}` : `$${daily.toFixed(2)}`) : '';
  const extras = tripExtras(booking);
  const instructions = String(booking.listingSnapshot?.checkInInstructions || booking.listingSnapshot?.pickupInstructions || booking.checkInInstructions || '').trim();
  const dailyKm = includedKm(booking);
  const tripBase = base(booking);
  const away = daysAway(booking, now);
  const opensLabel = Number.isFinite(startMs) ? (() => {
    const w = whenParts(startMs - 3600000, zone);
    return `${w.weekday}, ${w.monthShort} ${w.day} at ${w.time}`;
  })() : '';
  const headline = pickupPassed ? `Pickup was ${pickupClock}` : startHeadline(booking, now);
  const total = guestTripLines(booking).total;
  const last4 = cardLast4(booking);

  const checkIn = open ? (
    <div className="trip-checkin-cta">
      <Button href={`${tripBase}/check-in`} icon={<CameraIcon size={18} />}>
        Start check-in
      </Button>
      <p className="trip-muted">{pickupPassed ? 'You are past the pickup time. Check in with your host when you meet.' : 'Do it with your host at pickup.'}</p>
    </div>
  ) : (
    <div className="trip-checkin-cta">
      <Button disabled icon={<CameraIcon size={18} />}>
        Start check-in
      </Button>
      <p className="trip-muted">{opensAt ? `Check-in opens ${opensAt}` : 'Check-in opens one hour before pickup.'}</p>
    </div>
  );

  const main = (
    <>
      <TripHero photo={photo} alt={title}>
        <div className="trip-hero__chips">
          <StatusChip label={pickupPassed ? 'Pickup passed' : 'Confirmed'} />
          {away ? <StatusChip label={away} tone="yellow" /> : null}
        </div>
        <h1 className="trip-hero__title">{headline}</h1>
        <p className="trip-hero__meta">
          {start && end ? `${pickupClock} → ${end.monthShort} ${end.d}, ${end.time} · ` : ''}
          {title} · Trip #{no}
        </p>
        <QuickActions
          actions={[
            { icon: <MessageIcon size={20} />, label: 'Message', onClick: message.open, disabled: message.busy },
            { icon: <MapIcon size={20} />, label: 'Directions', href: where ? directionsHref(where) : undefined, external: true, disabled: !where },
            { icon: <DocumentIcon size={20} />, label: 'Agreement', href: `${tripBase}/agreement` },
            { icon: <PlusIcon size={20} />, label: 'Extend', href: `${tripBase}/extend` },
          ]}
        />
      </TripHero>

      <TripCardBox title="Check-in takes about 5 minutes">
        <ol className="trip-steps3">
          <li>
            <span className="trip-steps3__icon" aria-hidden><CameraIcon size={18} /></span>
            <b>Walk around the car</b>
            <span>Outlines show you each photo to take. 10 photos, including fuel, odometer and your licence.</span>
          </li>
          <li>
            <span className="trip-steps3__icon" aria-hidden><PencilIcon size={18} /></span>
            <b>Sign the agreement</b>
            <span>Type your full name. Your host signs too.</span>
          </li>
          <li>
            <span className="trip-steps3__icon" aria-hidden><KeyIcon size={18} /></span>
            <b>Get the keys and go</b>
            <span>Your host hands them over, or follows their lockbox instructions.</span>
          </li>
        </ol>
        {desktop ? null : checkIn}
      </TripCardBox>

      <TripCardBox
        title="Pickup and return"
        action={
          where ? (
            <Button variant="secondary" size="sm" href={directionsHref(where)} target="_blank" icon={<MapIcon size={16} />}>
              Directions
            </Button>
          ) : null
        }
      >
        <dl className="trip-facts">
          <FactRow label="Pick up" value={start ? `${start.weekday}, ${start.monthShort} ${start.d} at ${start.time}` : bookedAt(booking, 'start')} detail={where} />
          <FactRow
            label="Return"
            value={end ? `${end.weekday}, ${end.monthShort} ${end.d} at ${end.time}` : bookedAt(booking, 'end')}
            detail={!booking.dropoffAddress || formatAddressLine(booking.dropoffAddress) === pickup ? 'Same spot' : formatAddressLine(booking.dropoffAddress)}
          />
          {instructions ? <FactRow label="Check-in instructions" value={`From ${host}`} detail={instructions} /> : null}
        </dl>
      </TripCardBox>

      <TripCardBox title="What’s included">
        <IconLine
          icon={<GaugeIcon size={18} />}
          title={includedLine(booking)}
          detail={dailyKm ? `${Math.round(dailyKm / Math.max(1, Number(booking.pricing?.tripDays) || 1))} km a day · then ${formatMoney(kmRate(booking))} for each extra km` : undefined}
        />
        {extras.map((e) => (
          <IconLine key={e.key} icon={extrasIcon(e.label)} title={e.label} detail={e.hint} />
        ))}
      </TripCardBox>

      <TripCardBox title="Your host">
        <PersonCard
          name={host}
          role="Your host"
          meta={hostMeta(booking)}
          photo={booking.listingSnapshot?.hostPhotoUri as string | undefined}
          href={booking.hostUserId ? `/u/${encodeURIComponent(booking.hostUserId)}` : undefined}
          action={
            <Button variant="secondary" size="sm" onClick={message.open} loading={message.busy}>
              Message
            </Button>
          }
        />
      </TripCardBox>

      <TripCardBox title="Payment">
        <ReceiptLines
          lines={paidLines(booking)}
          total={{ label: last4 ? `Paid · ${cardName(booking)}` : 'Paid', amount: moneyLabel(total) }}
        />
        {free ? (
          <p className="trip-muted">
            {freeUntilMs && now < freeUntilMs
              ? `Free cancellation until ${free.weekday}, ${free.monthShort} ${free.day}, ${free.time}.`
              : `Free cancellation ended ${free.monthShort} ${free.day}, ${free.time}${dayPrice ? ` · cancelling now keeps 1 day (${dayPrice})` : ''}.`}
          </p>
        ) : null}
      </TripCardBox>

      <div className="trip-endrow">
        {pickupPassed ? null : (
          <Button variant="danger" href={`${tripBase}/cancel`}>
            Cancel trip
          </Button>
        )}
        <Button variant="secondary" onClick={() => openTripHelp(booking.id)}>
          Get help with this trip
        </Button>
      </div>
    </>
  );

  const aside = (
    <>
      {desktop ? (
        <QrCard
          title="Check in on your phone"
          text={open ? 'Open now' : opensLabel ? `Opens ${opensLabel}` : 'Opens one hour before pickup'}
          path={`${tripBase}/check-in`}
        />
      ) : null}
      {desktop ? (
        <p className="trip-muted trip-aside-note">
          Already on your phone? Tap Start check-in on this page. Do it with your host at pickup.
        </p>
      ) : null}
      <TripCardBox title="Before you go">
        <p className="trip-muted">Bring your driver’s licence. Your host checks it matches your profile.</p>
        <p className="trip-muted">Running late? Message {host} from here or the app.</p>
      </TripCardBox>
    </>
  );

  return <TripLayout main={main} aside={aside} />;
}

// ─── In progress ───────────────────────────────────────────────────────────────

function timeLeft(booking: Trip, now: number): string {
  const ms = Math.max(0, tripEndMs(booking) - now);
  const hours = Math.floor(ms / 3600000);
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  if (days > 0) return `${days} day${days === 1 ? '' : 's'} ${rest} hr`;
  const mins = Math.floor((ms % 3600000) / 60000);
  if (hours > 0) return `${hours} hr ${mins} min`;
  return `${Math.max(1, mins)} min`;
}

function minutesUntil(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60000));
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h} h ${m} min` : `${h} hour${h === 1 ? '' : 's'}`;
}

export function GuestActive({ booking }: { booking: Trip }) {
  const { message, host, title, photo, no, zone } = useTripCommon(booking);
  const now = useNow();
  const desktop = useIsDesktop();
  const tripBase = base(booking);
  const checkingOut = booking.status === 'checkout_pending';
  const endMs = tripEndMs(booking);
  const overdue = Boolean(endMs && now > endMs);
  const pastGrace = Boolean(endMs && now > endMs + POLICY_COPY.graceMinutes * 60000);
  const pickup = pickupAddress(booking);
  const dropoff = formatAddressLine(booking.dropoffAddress) || pickup;
  const sameSpot = !booking.dropoffAddress || booking.dropoffAddress === booking.pickupAddress;
  const readings = mergedReading(booking.guestCheckInReadings, booking.hostCheckInReadings);
  const checkInPhotos = photoList(booking.guestCheckInPhotos || booking.conditionPhotosPre);
  const photoCount = checkInPhotos.length || Number(readings.photoCount) || 0;
  const startedAt = readings.at || booking.tripStartedAt || booking.checkInCompletedAt;
  const picked = atLabel(startedAt, zone) || bookedAt(booking, 'start');
  const photoWhen = atLabel(startedAt, zone, 'comma');
  const extension = booking.status === 'extension_pending' ? (booking.extension as Record<string, any> | undefined) : null;
  const extensionHold = Number(extension?.pricing?.grandTotal);
  const extWhen = extension?.newEndMs ? whenParts(Number(extension.newEndMs), zone) : null;
  const odo = Number(readings.odometerKm);
  const km = includedKm(booking);
  const days = Math.max(1, Math.round(Number(booking.pricing?.tripDays) || 1));
  const extras = tripExtras(booking);
  const paid = guestTripLines(booking).total;
  const endingSoon = !checkingOut && !overdue && endMs > now && endMs - now <= 86400000;
  const endClock = booking.bookingDates?.endTime || whenParts(endMs, zone).time;
  // The 2 hours before the return time, the grace period, and after it (new-terms trips only).
  const ret = checkingOut ? null : returnState(booking, now);

  const header = ret ? (
    <>
      <ReturnRide photo={photo} title={title} meta={`Hosted by ${host} · ${no}`} />
      <ReturnCard state={ret} />
      {ret.kind === 'late' ? (
        <LateOptions host={host} state={ret} extendHref={`${tripBase}/extend`} returnHref={`${tripBase}/check-out`} />
      ) : null}
    </>
  ) : (
    <section className={`trip-live${overdue ? ' trip-live--late' : ''}`}>
      <div className="trip-live__scene" aria-hidden>
        <Scene name="tripStarted" width={420} />
      </div>
      <div className="trip-live__copy">
        <p className="trip-live__kicker">
          <span className="trip-live__dot" aria-hidden />
          {checkingOut ? 'FINISH CHECKOUT' : 'TRIP IN PROGRESS'}
        </p>
        <p className="trip-live__left">{checkingOut ? 'Finish checkout' : overdue ? 'Return was due' : timeLeft(booking, now)}</p>
        <p className="trip-live__detail">
          {checkingOut
            ? overdue
              ? `${pastGrace ? POLICY_COPY.lateNoticeGuest : POLICY_COPY.graceNote} Finish checkout with your host.`
              : 'Pick up where you left off'
            : overdue
              ? pastGrace
                ? POLICY_COPY.lateNoticeGuest
                : `${POLICY_COPY.graceNote} Head back when you can.`
              : `left · return ${formatReturnClock(booking.bookingDates, booking.listingSnapshot)}`}
        </p>
        <p className="trip-live__ride">{title}</p>
        <p className="trip-live__meta">
          {host} · Trip #{no}
        </p>
      </div>
      {photo ? <img className="trip-live__photo" src={photo} alt={title} /> : null}
    </section>
  );

  const endButton = (
    <div className="trip-checkin-cta">
      <Button variant="dark" href={`${tripBase}/check-out`}>
        {checkingOut ? 'Finish checkout' : 'End trip'}
      </Button>
      <p className="trip-muted">You’ll take return photos, just like check-in.</p>
    </div>
  );

  const main = (
    <>
      {header}
      {endingSoon && !ret ? (
        <TripCardBox tone="yellow" className="trip-banner">
          <div className="trip-banner__row">
            <ClockIcon size={22} />
            <div>
              <p className="trip-banner__title">Heading back soon?</p>
              <p className="trip-muted">{`${minutesUntil(endMs - now)} until your ${endClock} return.`}</p>
            </div>
          </div>
          <div className="trip-banner__actions">
            <Button size="sm" href={`${tripBase}/check-out`}>
              Start return
            </Button>
            {booking.status === 'extension_pending' ? null : (
              <Button size="sm" variant="secondary" href={`${tripBase}/extend`}>
                Ask for more time
              </Button>
            )}
          </div>
        </TripCardBox>
      ) : null}
      <TripCardBox>
        <QuickActions
          actions={[
            { icon: <MessageIcon size={20} />, label: 'Message', onClick: message.open, disabled: message.busy },
            { icon: <MapIcon size={20} />, label: 'Directions', href: dropoff ? directionsHref(dropoff) : undefined, external: true, disabled: !dropoff },
            ...(checkingOut || extension ? [] : [{ icon: <PlusIcon size={20} />, label: 'Extend', href: `${tripBase}/extend` }]),
            { icon: <HelpIcon size={20} />, label: 'Get help', onClick: () => openTripHelp(booking.id) },
          ]}
        />
      </TripCardBox>

      {extension ? (
        <TripCardBox title="Extension requested" tone="yellow">
          <p className="trip-body">
            {extWhen ? `Extension to ${extWhen.weekday} ${extWhen.monthShort} ${extWhen.day} requested · waiting for ${host}` : `Extension requested · waiting for ${host}`}
            {Number.isFinite(extensionHold) && extensionHold > 0 ? ` · $${extensionHold.toFixed(2)} held` : ''}
          </p>
          <p className="trip-muted">{`Your return stays ${formatReturnClock(booking.bookingDates, booking.listingSnapshot)} until ${host} approves.`}</p>
        </TripCardBox>
      ) : null}

      <TripCardBox title="Your trip">
        <dl className="trip-facts">
          <FactRow label="Picked up" value={picked || 'At pickup'} detail={pickup} />
          <FactRow label="Return by" value={bookedAt(booking, 'end') || formatReturnClock(booking.bookingDates, booking.listingSnapshot)} detail={dropoff ? `${dropoff}${sameSpot ? ' · same spot' : ''}` : ''} />
        </dl>
        <p className="trip-muted">{POLICY_COPY.graceNote}</p>
        {dropoff ? (
          <Button variant="secondary" full href={directionsHref(dropoff)} target="_blank" icon={<NavigationIcon size={16} />}>
            Directions to the return spot
          </Button>
        ) : null}
      </TripCardBox>

      <TripCardBox title="Kilometres">
        <p className="trip-km">
          <b>{km ? `${km.toLocaleString('en-CA')} km` : 'Unlimited'}</b>
          <span>{km ? `included · ${Math.round(km / days)} km a day · then ${formatMoney(kmRate(booking))} for each extra km` : 'kilometres'}</span>
        </p>
        {Number.isFinite(odo) && odo > 0 ? (
          <p className="trip-odo">
            Odometer at check-in <b>{odo.toLocaleString('en-CA')} km</b>
          </p>
        ) : null}
        <p className="trip-muted">Your return photos record the final reading. Extra kilometres are charged after the trip.</p>
      </TripCardBox>

      {extras.length ? (
        <TripCardBox title="Extras">
          {extras.map((e) => (
            <IconLine key={e.key} icon={extrasIcon(e.label)} title={e.label} detail={e.hint} />
          ))}
        </TripCardBox>
      ) : null}

      <TripCardBox title="Documents">
        <div className="trip-list">
          <LinkRow
            icon={<CameraIcon size={18} />}
            title="Check-in photos"
            detail={photoCount ? `${photoCount} photo${photoCount === 1 ? '' : 's'}${photoWhen ? ` · ${photoWhen}` : ''}` : 'Saved at pickup'}
            href={`${tripBase}/photos`}
            state={{ fromTrip: true }}
          />
          <LinkRow icon={<DocumentIcon size={18} />} title="Rental agreement" detail={`Signed by you and ${host}`} href={`${tripBase}/agreement`} />
          <LinkRow
            icon={<ReceiptIcon size={18} />}
            title="Receipt"
            detail={`${moneyLabel(paid)} paid · ${cardName(booking)}`}
            href={`${tripBase}/receipt`}
            state={{ fromTrip: true }}
          />
        </div>
      </TripCardBox>

      {desktop ? null : endButton}
      <p className="trip-muted">
        Bringing it back early? <button type="button" className="trip-inline-link" onClick={message.open}>Message your host.</button> Early returns aren’t refunded.
      </p>
    </>
  );

  const aside = (
    <>
      {ret ? (
        <TripCardBox title="Your trip">
          <dl className="trip-facts">
            <FactRow label="Dates" value={formatTripRangeShort(booking.bookingDates, booking.listingSnapshot)} detail={`${ret.kind === 'late' ? 'Was due back' : 'Due back'} ${ret.clock}`} />
            <FactRow label="Return spot" value={sameSpot ? 'Same spot as pickup' : dropoff} />
          </dl>
          <Button full href={`${tripBase}/extend`}>
            Extend trip
          </Button>
          <Button variant="secondary" full onClick={message.open} loading={message.busy}>
            {`Message ${host}`}
          </Button>
          <Button variant="secondary" full href={`${tripBase}/check-out`}>
            End trip
          </Button>
        </TripCardBox>
      ) : null}
      {desktop ? (
        <QrCard title={checkingOut ? 'Finish checkout on your phone' : 'End your trip on your phone'} text="Return photos, like check-in" path={`${tripBase}/check-out`} />
      ) : null}
      {desktop ? (
        <p className="trip-muted trip-aside-note">
          On your phone already? Tap End trip on this page. You’ll take 8 return photos, then hand back the keys.
        </p>
      ) : null}
      {checkingOut || ret ? null : (
        <TripCardBox title="Need more time?">
          <p className="trip-muted">{`Ask ${host} for an extension. Your return time stays the same until they approve.`}</p>
          {pastGrace ? <p className="trip-muted">{POLICY_COPY.lateExtensionLine}</p> : null}
          <Button variant="secondary" full href={`${tripBase}/extend`} disabled={Boolean(extension)}>
            {extension ? 'Extension requested' : 'Extend trip'}
          </Button>
        </TripCardBox>
      )}
      <TripCardBox title="Accident or breakdown?">
        <p className="trip-muted">Call 911 if anyone is hurt. Then call us at 204-977-7677.</p>
        <Button variant="danger" full onClick={() => openTripHelp(booking.id, 'Accident or breakdown')}>
          What to do now
        </Button>
      </TripCardBox>
    </>
  );

  return <TripLayout main={main} aside={aside} />;
}

// ─── Past: completed ───────────────────────────────────────────────────────────

function lateLine(actual: number, due: number, chargedLate: boolean): string {
  if (!actual || !due) return '';
  const late = actual - due;
  if (late < 30 * 60 * 1000) return 'On time';
  if (!chargedLate) return '';
  const mins = Math.round(late / 60000);
  if (mins < 60) return `${mins} min late`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest ? `${hours} h ${rest} min late` : `${hours} h late`;
}

export function agreementLine(booking: Trip, host: string): string {
  const hostSigned = booking.hostAgreementSignedAt || booking.hostCheckedInAt || photoList(booking.hostCheckInPhotos).length;
  if (hostSigned) return `Signed by you and ${host}`;
  if (booking.hostTermsAcceptedAt) return `Signed by you · ${host} accepted the terms`;
  return 'Signed by you';
}

export function GuestPast({ booking }: { booking: Trip }) {
  const { message, host, title, photo, no, zone } = useTripCommon(booking);
  const tripBase = base(booking);
  const startRead = mergedReading(booking.guestCheckInReadings, booking.hostCheckInReadings);
  const endRead = mergedReading(booking.guestReturnReadings, booking.hostReturnReadings);
  const startKm = Number(startRead.odometerKm);
  const endKm = Number(endRead.odometerKm);
  const hasReadings = Number.isFinite(startKm) && Number.isFinite(endKm) && startKm > 0 && endKm > 0;
  const driven = hasReadings ? Math.max(0, Math.round(endKm - startKm)) : null;
  const days = Math.max(1, Math.round(Number(booking.pricing?.tripDays) || 1));
  const included = includedKm(booking);
  const extra = driven != null && included != null ? Math.max(0, driven - included) : 0;
  const checkInPhotos = photoList(booking.guestCheckInPhotos);
  const returnPhotos = photoList(booking.guestReturnPhotos);
  const review = booking.guestReview as { rating?: number; text?: string } | undefined;
  const due = Number(booking.bookingDates?.end);
  const returnedAt = Number(endRead.at);
  const pickedAt = Number(startRead.at);
  const fuelOut = FUEL_LABEL[String(startRead.fuel || '')];
  const fuelIn = FUEL_LABEL[String(endRead.fuel || '')];
  const prepaidFuel = tripExtras(booking).some((e) => e.label === 'Prepaid fuel');
  const charges = booking.afterTripCharges as Record<string, any> | undefined;
  const chargeItems: Array<Record<string, any>> = Array.isArray(charges?.items) ? charges!.items : [];
  const chargeLines = afterTripGuestLines(charges);
  const chargeDeclined = String(charges?.status || '') === 'declined';
  const chargedLate = chargeItems.some((i) => /late/i.test(`${i.type || ''} ${i.label || ''}`));
  const breakdown = booking.breakdownHold && !(booking.breakdownHold as Record<string, any>).decision;
  const receipt = guestTripLines(booking);
  const paidAt = atLabel(booking.paymentCapturedAt || booking.createdAt, zone).split(' at ')[0];
  const chargesCents = Number(charges?.guestCents) || 0;
  const chargedAt = atLabel(charges?.chargedAt || charges?.sentAt, zone).split(' at ')[0];
  const showCharges = chargeLines.length > 0 && charges?.status !== 'none';
  const listingHref = `/find-your-car/${encodeURIComponent(booking.listingId)}`;

  const chargeRows: ReceiptLine[] = chargeLines.map((l) => ({ label: l.label, detail: l.detail, amount: moneyLabel(l.amount) }));

  const main = (
    <>
      <TripHero photo={photo} alt={title}>
        <div className="trip-hero__chips">
          <StatusChip
            label={breakdown ? 'Breakdown reported' : booking.status === 'checkout_pending' ? 'Returned · host is checking' : 'Completed'}
            tone={breakdown ? 'yellow' : 'mint'}
          />
        </div>
        <h1 className="trip-hero__title">{title}</h1>
        <p className="trip-hero__meta">{`${tripRange(booking)} · ${days} day${days === 1 ? '' : 's'} · ${host} · Trip #${no}`}</p>
        {breakdown ? <p className="trip-muted">You reported a breakdown · support is reviewing a refund</p> : null}
      </TripHero>

      {chargeDeclined ? (
        <TripCardBox tone="warn" title={`Payment needed · ${moneyLabel(chargesCents / 100)}`}>
          <div className="trip-endrow">
            <Button href={`${tripBase}/charges`}>Pay now</Button>
            <Button variant="secondary" href="/profile/payments">
              Change card
            </Button>
          </div>
        </TripCardBox>
      ) : null}

      {booking.status === 'completed' || review?.rating ? (
        <TripCardBox className="trip-review-card">
          <IconLine
            icon={<StarIcon size={22} />}
            title={review?.rating ? `You rated ${review.rating}` : `How was the ${modelName(booking)}?`}
            detail={review?.text || `Your review helps other guests and ${host}.`}
          />
          {review?.rating ? null : <Button href={`${tripBase}/review`}>Leave a review</Button>}
        </TripCardBox>
      ) : null}

      <TripCardBox title="Trip summary">
        <dl className="trip-facts">
          <FactRow label="Picked up" value={atLabel(pickedAt, zone) || bookedAt(booking, 'start')} detail={pickupAddress(booking)} />
          <FactRow label="Returned" value={atLabel(returnedAt, zone) || bookedAt(booking, 'end')} detail={returnedAt ? lateLine(returnedAt, due, chargedLate) : ''} />
          {hasReadings ? (
            <FactRow
              label="Driven"
              value={`${driven!.toLocaleString('en-CA')} km`}
              detail={
                included == null
                  ? `${startKm.toLocaleString('en-CA')} → ${endKm.toLocaleString('en-CA')} km · Unlimited`
                  : `${startKm.toLocaleString('en-CA')} → ${endKm.toLocaleString('en-CA')} km · ${included.toLocaleString('en-CA')} included${extra ? `, ${extra.toLocaleString('en-CA')} extra` : ''}`
              }
            />
          ) : null}
          {fuelOut || fuelIn ? (
            <FactRow
              label="Fuel"
              value={`Picked up ${fuelOut || '—'} · returned ${fuelIn || '—'}`}
              detail={prepaidFuel ? 'Prepaid fuel' : 'Prepaid fuel not added'}
            />
          ) : null}
        </dl>
      </TripCardBox>

      {checkInPhotos.length || returnPhotos.length ? (
        <TripCardBox title="Photos">
          <PhotoStrip title="Check-in" when={atLabel(pickedAt, zone, 'comma')} photos={checkInPhotos} />
          <PhotoStrip title="Return" when={atLabel(returnedAt, zone, 'comma')} photos={returnPhotos} />
        </TripCardBox>
      ) : null}

      <TripCardBox title="Rental agreement">
        <LinkRow icon={<DocumentIcon size={18} />} title="Rental agreement" detail={agreementLine(booking, host)} href={`${tripBase}/agreement`} />
      </TripCardBox>

      <TripCardBox title="Your host">
        <PersonCard
          name={host}
          role="Your host"
          meta={hostMeta(booking)}
          photo={booking.listingSnapshot?.hostPhotoUri as string | undefined}
          href={booking.hostUserId ? `/u/${encodeURIComponent(booking.hostUserId)}` : undefined}
          action={
            <Button variant="secondary" size="sm" onClick={message.open} loading={message.busy}>
              Message
            </Button>
          }
        />
      </TripCardBox>
    </>
  );

  const aside = (
    <>
      <TripCardBox title="Receipt" className="trip-receipt-card">
        <ReceiptLines
          lines={paidLines(booking)}
          total={{ label: <>{paidAt ? `Paid ${paidAt}` : 'Paid'} <span className="trip-muted">{cardName(booking)}</span></>, amount: moneyLabel(receipt.total) }}
        />
        {showCharges ? (
          <div className="trip-charges-block">
            <p className="trip-charges-block__title">{chargeDeclined ? 'Payment failed — update your card' : `After-trip charges from ${host}`}</p>
            <ReceiptLines
              lines={chargeRows}
              total={{
                label: chargeDeclined ? 'Not paid' : <>{chargedAt ? `Charged ${chargedAt}` : 'Charged'} <span className="trip-muted">{cardName(booking)}</span></>,
                amount: moneyLabel(chargesCents / 100),
              }}
            />
            {chargeDeclined ? null : (
              <>
                <div className="trip-grandtotal">
                  <span>Total</span>
                  <span>{moneyLabel(receipt.total + chargesCents / 100)}</span>
                </div>
                <Link className="trip-link" to={`${tripBase}/charges`} state={{ fromTrip: true }}>
                  See the after-trip charges
                </Link>
              </>
            )}
          </div>
        ) : null}
      </TripCardBox>

      <TripCardBox>
        <Button full variant="secondary" onClick={() => openTripHelp(booking.id)} icon={<HelpIcon size={18} />}>
          Get help with this trip
        </Button>
        <p className="trip-muted trip-center">Charges, damage or something you left behind.</p>
        <Button full href={listingHref}>
          Book this ride again
        </Button>
      </TripCardBox>
    </>
  );

  return <TripLayout main={main} aside={aside} />;
}

// ─── Closed: cancelled / declined / no-show ────────────────────────────────────

function happened(booking: Trip, host: string, zone: string): string {
  const status = String(booking.status || '').toLowerCase();
  const who = String(booking.cancelledBy || booking.cancelledByRole || '').toLowerCase();
  const date = atLabel(booking.cancelledAt || booking.paymentRefundedAt || booking.declinedAt, zone).split(' at ')[0];
  const amount = moneyLabel(booking.pricing?.grandTotal);
  if (mergedNote(booking)) return mergedNote(booking);
  if (isClosedNoShow(booking) || status === 'no_show') return 'You were marked as a no-show';
  if (booking.lateCancel) return 'Late cancellation';
  if (status === 'declined') return `${host} declined · you weren't charged`;
  if (who === 'host') return `${host} had to cancel · full refund`;
  const card = cardLast4(booking) ? ` to ${cardName(booking)}` : '';
  return `You cancelled${date ? ` on ${date}` : ''} · refunded ${amount}${card}`;
}

export function GuestClosed({ booking }: { booking: Trip }) {
  const { host, title, photo, no, zone } = useTripCommon(booking);
  const status = String(booking.status || '').toLowerCase();
  const declined = status === 'declined';
  const noShow = isClosedNoShow(booking);
  const merged = Boolean(mergedNote(booking));
  const hostCancelled = !merged && String(booking.cancelledBy || booking.cancelledByRole || '').toLowerCase() === 'host';
  const late = booking.lateCancel as Record<string, any> | undefined;
  const lateChargeFailed = Boolean(
    late && (String(late.status || '') === 'declined' || String(late.status || '') === 'support' || (Number(late.guestCents) > 0 && !late.stripeChargeId && !late.paymentIntentId)),
  );
  const kept = late ? Number(late.guestCents) / 100 : 0;
  const refunded = late ? Number(late.refundCents) / 100 : 0;
  const total = Number(booking.pricing?.grandTotal);
  const last4 = cardLast4(booking);
  const start = tripWallMoment(booking.bookingDates, 'start', booking.listingSnapshot);
  const similarHref = `/find-your-car${booking.listingSnapshot?.city ? `?city=${encodeURIComponent(String(booking.listingSnapshot.city))}` : ''}`;
  const listingHref = `/find-your-car/${encodeURIComponent(booking.listingId)}`;
  const chip = merged ? 'Moved to extension' : noShow ? 'No-show' : declined ? 'Declined' : late ? 'Late cancellation' : 'Cancelled';

  const lines: ReceiptLine[] = noShow
    ? [
        {
          label: Number(booking.noShow?.days) >= 2 ? `${moneyLabel(Number(booking.noShow?.keptBaseCents) / 100)} × 1 day` : '50% of the trip',
          amount: moneyLabel(Number(booking.noShow?.keptBaseCents) / 100),
        },
      ]
    : paidLines(booking);
  if (late) {
    lines.push({ label: 'Paid', amount: moneyLabel(total) });
    lines.push({ label: `Kept by ${host} · 1 day, late cancellation`, amount: moneyLabel(kept) });
  }
  const finalLabel = merged
    ? mergedNote(booking)
    : noShow
    ? [atLabel(booking.noShow?.chargedAt, zone).split(' at ')[0] ? `Charged ${atLabel(booking.noShow?.chargedAt, zone).split(' at ')[0]}` : '', last4 ? cardName(booking) : '', 'No-show'].filter(Boolean).join(' · ')
    : declined
      ? 'Not charged'
      : lateChargeFailed
        ? 'Payment failed — update your card'
        : late
          ? `Refunded to ${last4 ? cardName(booking) : 'your card'}`
          : 'Refund';
  const finalAmount = merged
    ? '—'
    : noShow
    ? moneyLabel(Number(booking.noShow?.guestCents) / 100)
    : declined
      ? '$0.00'
      : lateChargeFailed
        ? 'Not paid'
        : late
          ? `−${moneyLabel(refunded)}`
          : `−${moneyLabel(total)}`;

  const main = (
    <>
      {hostCancelled ? (
        <TripCardBox className="trip-hostcancel">
          <Scene name="hostCancelled" width={280} />
          <h1 className="trip-hostcancel__title">{`${host} had to cancel`}</h1>
          <p className="trip-muted">{`Sorry about that. Here are similar rides${start ? ` for ${start.monthShort} ${start.d}` : ''}.`}</p>
          <div className="trip-endrow trip-endrow--center">
            <Button href={similarHref}>See similar rides</Button>
            <Button variant="secondary" onClick={() => openTripHelp(booking.id, 'Host cancelled')}>
              Contact support
            </Button>
          </div>
        </TripCardBox>
      ) : null}
      <TripHero photo={photo} alt={title}>
        <div className="trip-hero__chips">
          <StatusChip label={chip} tone="grey" />
        </div>
        {hostCancelled ? <h2 className="trip-hero__title">{title}</h2> : <h1 className="trip-hero__title">{title}</h1>}
        <p className="trip-hero__meta">{`${tripRange(booking)} · ${host} · Trip #${no}`}</p>
      </TripHero>

      <TripCardBox>
        <p className="trip-body trip-body--strong">{happened(booking, host, zone)}</p>
        {late ? (
          <p className="trip-muted">
            {lateChargeFailed
              ? `You cancelled less than 24 h before pickup, so 1 day (${moneyLabel(kept)}) should have been kept, but we couldn't charge your card.`
              : `You cancelled less than 24 h before pickup, so 1 day (${moneyLabel(kept)}) was kept.`}
          </p>
        ) : null}
        {noShow ? (
          <p className="trip-muted">
            Were you there?{' '}
            <button type="button" className="trip-inline-link" onClick={() => openTripHelp(booking.id, 'No-show dispute')}>
              Message us
            </button>{' '}
            within 24 hours and we'll look into it.
          </p>
        ) : null}
      </TripCardBox>

      <TripCardBox>
        <PersonCard
          name={host}
          role="Your host"
          meta={hostMeta(booking)}
          photo={booking.listingSnapshot?.hostPhotoUri as string | undefined}
          href={booking.hostUserId ? `/u/${encodeURIComponent(booking.hostUserId)}` : undefined}
        />
        <div className="trip-list">
          <LinkRow icon={<HelpIcon size={18} />} title="Get help with this trip" detail="Charges, damage or something you left behind" onClick={() => openTripHelp(booking.id)} />
        </div>
      </TripCardBox>
    </>
  );

  const aside = (
    <>
      <TripCardBox title="Receipt">
        <ReceiptLines lines={lines} total={{ label: finalLabel, amount: finalAmount }} />
        {declined || noShow || late || !last4 ? null : <p className="trip-muted">{cardName(booking)}</p>}
        {lateChargeFailed ? (
          <Button variant="secondary" href="/profile/payments" icon={<CardIcon size={18} />}>
            Change card
          </Button>
        ) : null}
      </TripCardBox>

      <TripCardBox>
        {declined ? (
          <Button full href={similarHref}>
            See available rides
          </Button>
        ) : null}
        <Button full variant={declined ? 'secondary' : 'primary'} href={listingHref}>
          Book this ride again
        </Button>
      </TripCardBox>
    </>
  );
  return <TripLayout main={main} aside={aside} />;
}
