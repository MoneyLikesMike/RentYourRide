import { useEffect } from 'react';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, PageShell } from '../components/ui';
import { trackEvent } from '../utils/analytics';

/** Keep Crisp visible on Contact (SPEC). Other marketing pages may hide it elsewhere. */
export default function ContactPage() {
  useEffect(() => {
    document.documentElement.classList.remove('ryr-hide-crisp');
  }, []);

  return (
    <PageShell>
      <PageMeta
        title="Contact Rent Your Ride | Help and support"
        description="Search the Help centre, message us, or call 204-977-7677 for trips happening now. We reply by email as soon as we can."
        canonical={`${SITE_ORIGIN}/contact`}
        jsonLd={breadcrumbLd([{ name: 'Contact', path: '/contact' }])}
      />
      <div className="mkt mkt--banded">
        <header className="mkt__intro">
          <p className="mkt__eyebrow">Contact</p>
          <h1 className="mkt__title">
            We’re here to <span className="mkt-mark">help</span>.
          </h1>
          <p className="mkt__lead">
            Most answers are in the Help centre. For anything else, message us and we’ll reply by
            email, usually within a few hours. Live chat is on this page too — we reply as soon as
            we can.
          </p>
        </header>

        <div className="mkt-grid-2">
          <div className="mkt-card">
            <h2>Search the Help centre</h2>
            <p>Booking, trips, hosting, payouts, account and damage.</p>
            <div className="mkt__actions">
              <Button
                href="/help"
                onClick={() => trackEvent('cta_click', { page: 'contact', cta: 'help' })}
              >
                Open Help centre
              </Button>
            </div>
          </div>
          <div className="mkt-card">
            <h2>Message us</h2>
            <p>Pick a topic and a trip, add photos. We reply by email.</p>
            <div className="mkt__actions">
              <Button
                href="/help/message"
                onClick={() => trackEvent('cta_click', { page: 'contact', cta: 'contact' })}
              >
                Message us
              </Button>
            </div>
          </div>
        </div>

        <div className="mkt-grid-2">
          <div className="mkt-card">
            <h2>On a trip right now?</h2>
            <p>Locked out, can’t find the car, or something’s wrong. Call us.</p>
            <p>
              <a href="tel:+12049777677">
                <strong>204-977-7677</strong>
              </a>
            </p>
          </div>
          <div className="mkt-card">
            <h2>Email</h2>
            <p>
              <a href="mailto:support@rentyourride.ca">support@rentyourride.ca</a>
            </p>
            <p>For partnerships and press, use the same address and we’ll pass it on.</p>
          </div>
        </div>

        <p className="mkt__lead">
          <strong>RentYourRide Ltd.</strong> · Winnipeg, Manitoba, Canada
        </p>
      </div>
    </PageShell>
  );
}
