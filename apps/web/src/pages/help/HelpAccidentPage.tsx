import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { listBookings, type BookingDto } from '../../api/bookings';
import PageMeta, { SITE_ORIGIN } from '../../components/PageMeta';
import { Button, PageShell } from '../../components/ui';
import { PhoneIcon } from '../../components/ui/icons';
import {
  COMPANY_PHONE_DISPLAY,
  COMPANY_PHONE_TEL,
} from '../../constants/helpTopics';
import { pickLiveGuestTrip } from '../../utils/activeGuestTrip';

const STEPS = [
  {
    title: 'Get somewhere safe',
    detail: 'Pull over if you can, turn on your hazard lights and stay out of traffic.',
  },
  {
    title: 'Take photos',
    detail:
      "The ride, the other vehicle, plates and the scene. Get the other driver's name, phone and insurance.",
  },
  {
    title: 'Call us',
    detail: "We'll help you sort out the next steps and let the host know.",
  },
  {
    title: 'Report it in your trip',
    detail: 'Add the photos to your trip so everything is in one place.',
  },
] as const;

export default function HelpAccidentPage() {
  const [search] = useSearchParams();
  const queryBookingId = search.get('bookingId') || '';
  const [bookingId, setBookingId] = useState(queryBookingId);

  useEffect(() => {
    if (queryBookingId) {
      setBookingId(queryBookingId);
      return;
    }
    let active = true;
    listBookings('guest')
      .then((rows) => {
        if (!active) return;
        const live = pickLiveGuestTrip(rows as BookingDto[]);
        if (live?.id) setBookingId(live.id);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [queryBookingId]);

  const reportHref = bookingId
    ? `/profile/trips/${encodeURIComponent(bookingId)}`
    : '/help/message';

  return (
    <PageShell>
      <PageMeta
        title="Accident or breakdown | Help centre"
        description="What to do right now if you’re in an accident or your ride breaks down."
        canonical={`${SITE_ORIGIN}/help/accident`}
      />
      <div className="mkt">
        <p className="mkt__eyebrow">
          <Link to="/help" style={{ color: 'inherit', textDecoration: 'none' }}>
            Help centre
          </Link>
        </p>
        <h1 className="mkt__title">Accident or breakdown</h1>
        <p className="mkt__lead">Take a breath. Here&apos;s what to do.</p>

        <a className="mkt-emergency" href="tel:911">
          <span className="mkt-icon" aria-hidden>
            <PhoneIcon />
          </span>
          <div>
            <strong>Call 911</strong>
            <span>If anyone is hurt or you&apos;re not safe</span>
          </div>
        </a>

        <section className="mkt-card" aria-label="Steps">
          <ol className="mkt-steps">
            {STEPS.map((step, index) => (
              <li key={step.title}>
                <span className="mkt-steps__n">{index + 1}</span>
                <div className="mkt-steps__body">
                  <b>{step.title}</b>
                  <span>{step.detail}</span>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <div className="mkt__actions" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <Button href={COMPANY_PHONE_TEL} variant="dark" icon={<PhoneIcon />}>
            Call Rent Your Ride · {COMPANY_PHONE_DISPLAY}
          </Button>
          <Button href={reportHref} variant="secondary">
            Report damage
          </Button>
        </div>
      </div>
    </PageShell>
  );
}
