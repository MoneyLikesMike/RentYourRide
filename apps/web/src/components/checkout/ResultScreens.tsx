import { useEffect, useRef, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, CheckIcon, Illustration, PageShell, PinIcon, ShieldCheckIcon, CalendarIcon } from '../ui';
import type { ArtName } from '../illustrations/art.generated';
import { useMessageTrip } from '../../utils/tripActions';

export type TripSummary = {
  rideName: string;
  /** "Nov 27 – Nov 29" */
  days: string;
  /** "10:00 AM" */
  pickupTime: string;
  place?: string;
  hostName?: string;
  listingId: string;
  startMs: number;
  endMs: number;
  /** Exact address, only when the API shared it. */
  pickupAddress?: string;
  /** Opens the trip conversation when Message host is tapped. */
  bookingId?: string;
};

function MessageHostButton({ bookingId }: { bookingId?: string }) {
  const { open, busy } = useMessageTrip(bookingId);
  if (!bookingId) {
    return (
      <Button variant="secondary" href="/messages">
        Message host
      </Button>
    );
  }
  return (
    <Button variant="secondary" onClick={() => void open()} disabled={busy}>
      {busy ? 'Opening…' : 'Message host'}
    </Button>
  );
}

type TimelineStep = { title: string; sub: string; state: 'done' | 'now' | 'next' };

export function Timeline({ steps, tone = 'teal' }: { steps: TimelineStep[]; tone?: 'teal' | 'amber' }) {
  return (
    <ol className={`rs-timeline rs-timeline--${tone}`}>
      {steps.map((s) => (
        <li key={s.title} className={`rs-timeline__step is-${s.state}`}>
          <span className="rs-timeline__dot" aria-hidden>
            {s.state === 'done' ? <CheckIcon size={14} /> : null}
          </span>
          <span>
            <span className="rs-timeline__title">{s.title}</span>
            <span className="rs-timeline__sub">{s.sub}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Frame({
  art,
  title,
  text,
  children,
  actions,
}: {
  art?: ArtName;
  title: string;
  text: ReactNode;
  children?: ReactNode;
  actions: ReactNode;
}) {
  // The screen swaps in without a page load, so move focus to the title for keyboard and screen-reader users.
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <PageShell width="center" tinted>
      <section className="rs">
        {art ? <Illustration name={art} size={art === 'requestSent' ? 280 : 160} /> : null}
        <h1 ref={titleRef} tabIndex={-1} className="rs__title">{title}</h1>
        <p className="rs__text">{text}</p>
        {children}
        <div className="rs__actions">{actions}</div>
      </section>
    </PageShell>
  );
}

function icsDate(ms: number): string {
  return new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Downloads a calendar file for the trip (works in every calendar app). */
export function downloadIcs(s: TripSummary): void {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Rent Your Ride//Trip//EN',
    'BEGIN:VEVENT',
    `UID:${s.listingId}-${s.startMs}@rentyourride.ca`,
    `DTSTAMP:${icsDate(Date.now())}`,
    `DTSTART:${icsDate(s.startMs)}`,
    `DTEND:${icsDate(s.endMs)}`,
    `SUMMARY:${s.rideName} (Rent Your Ride)`,
    s.place ? `LOCATION:${s.pickupAddress || s.place}` : '',
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'rent-your-ride-trip.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function directionsUrl(s: TripSummary): string {
  const dest = s.pickupAddress || s.place || '';
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

function SummaryCard({ s, hint }: { s: TripSummary; hint?: string }) {
  return (
    <Card className="rs-summary">
      <p className="rs-summary__days">
        <CalendarIcon size={18} /> {s.days}
      </p>
      <p className="rs-summary__sub">
        {s.pickupTime} pickup
        {s.place ? ` · ${s.place}` : ''}
        {hint ? ` · ${hint}` : ''}
      </p>
    </Card>
  );
}

/** Instant book: the trip is confirmed. */
export function BookedScreen({ s }: { s: TripSummary }) {
  return (
    <Frame
      art="youreBooked"
      title="You’re booked!"
      text={`Your ${s.rideName} is ready for ${s.days.split(' – ')[0]}. No waiting on the host.`}
      actions={
        <>
          <Button href="/profile/trips">View my trip</Button>
          <Button variant="secondary" onClick={() => downloadIcs(s)} icon={<CalendarIcon size={18} />}>
            Add to calendar
          </Button>
          <Button variant="secondary" href={directionsUrl(s)} target="_blank" icon={<PinIcon size={18} />}>
            Get directions
          </Button>
          <MessageHostButton bookingId={s.bookingId} />
        </>
      }
    >
      <SummaryCard s={s} hint="pickup spot from your host" />
    </Frame>
  );
}

/** Request: the host has up to 8 hours to reply. */
export function RequestSentScreen({ s }: { s: TripSummary }) {
  const host = s.hostName || 'The host';
  return (
    <Frame
      art="requestSent"
      title="Request sent!"
      text={`We’ve sent your request for the ${s.rideName} to ${(s.hostName || 'the host').replace(/\.$/, '')}.`}
      actions={
        <>
          <Button href="/profile/trips">View my trip</Button>
          <MessageHostButton bookingId={s.bookingId} />
        </>
      }
    >
      <Card className="rs-card">
        <Timeline
          steps={[
            { title: 'Request sent', sub: 'Just now', state: 'done' },
            {
              title: `${host} is reviewing it`,
              sub: 'They have up to 8 hours to reply. We’ll email and notify you.',
              state: 'now',
            },
            { title: 'You’re booked', sub: 'Your trip shows up in Trips.', state: 'next' },
            { title: `Check in on ${s.days.split(' – ')[0]}`, sub: 'On your phone, with photos and the agreement.', state: 'next' },
          ]}
        />
      </Card>
    </Frame>
  );
}

/** A request held while the guest's licence is checked. */
export function RequestSavedScreen({ s }: { s: TripSummary }) {
  const host = s.hostName || 'the host';
  return (
    <Frame
      title="Request saved"
      text={`Your request goes to ${host} as soon as your licence is approved. Nothing else to do.`}
      actions={
        <>
          <Button href="/profile/trips">View my trip</Button>
          <Button variant="secondary" href="/find-your-car">
            Keep browsing
          </Button>
        </>
      }
    >
      <div className="rs-badge" aria-hidden>
        <ShieldCheckIcon size={36} />
      </div>
      <Card className="rs-card">
        <p className="rs-card__head">
          {s.rideName} · {s.days}
        </p>
        <Timeline
          tone="amber"
          steps={[
            { title: 'Request saved', sub: 'Just now', state: 'done' },
            { title: 'Checking your licence', sub: 'We’ll notify you when it’s done.', state: 'now' },
            { title: `Sent to ${host}`, sub: 'Automatically, the moment you’re approved.', state: 'next' },
          ]}
        />
        <p className="rs-card__link">
          <Link to="/verify-licence">See your licence check</Link>
        </p>
      </Card>
    </Frame>
  );
}

export function CardDeclinedScreen({
  message,
  onUseAnother,
  onTryAgain,
}: {
  message?: string;
  onUseAnother: () => void;
  onTryAgain: () => void;
}) {
  return (
    <Frame
      art="cardDeclined"
      title="Card declined"
      text={message || 'Your bank didn’t approve this payment. Try another card.'}
      actions={
        <>
          <Button onClick={onUseAnother}>Use another card</Button>
          <Button variant="secondary" onClick={onTryAgain}>
            Try again
          </Button>
        </>
      }
    />
  );
}

export function DatesBookedScreen({
  onPickDates,
  similarHref,
  datesLabel,
}: {
  onPickDates: () => void;
  similarHref: string;
  /** "Nov 27 – 29" */
  datesLabel?: string;
}) {
  return (
    <Frame
      art="datesBooked"
      title="Those dates just got booked"
      text={`Someone booked ${datesLabel ? `${datesLabel} ` : 'them '}a moment ago.`}
      actions={
        <>
          <Button onClick={onPickDates}>Pick new dates</Button>
          <Button variant="secondary" href={similarHref}>
            Similar rides
          </Button>
        </>
      }
    />
  );
}

/** Reached from a notification or email through the trip page. */
export function HostDeclinedScreen({ findHref, hostName }: { findHref: string; hostName?: string }) {
  return (
    <Frame
      art="hostCantTake"
      title={`${hostName || 'The host'} can’t take this trip`}
      text="No charge. Here are rides free on the same dates."
      actions={<Button href={findHref}>See available rides</Button>}
    />
  );
}

export function RequestExpiredScreen({
  requestAgainHref,
  findHref,
  hostName,
}: {
  requestAgainHref: string;
  findHref: string;
  hostName?: string;
}) {
  return (
    <Frame
      art="requestExpired"
      title="Your request expired"
      text={`${hostName || 'The host'} didn’t reply in time. No charge.`}
      actions={
        <>
          <Button href={requestAgainHref}>Request again</Button>
          <Button variant="secondary" href={findHref}>
            Find another ride
          </Button>
        </>
      }
    />
  );
}
