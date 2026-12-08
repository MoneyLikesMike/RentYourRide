import { useEffect, useRef, type ReactNode } from 'react';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, PageShell } from '../components/ui';
import { AppStoreBadge } from '../components/StoreBadges';
import { APP_STORE_URL } from '../constants/appStore';
import { trackEvent } from '../utils/analytics';
import { useReveal } from '../hooks/useReveal';

const GUEST_STEPS = [
  {
    title: 'Find your ride',
    text: 'Search by city and dates and see cars, SUVs and trucks from hosts around you. Prices include all fees.',
  },
  {
    title: 'Book in minutes',
    text: 'Instant book, or send a request. Hosts have up to 8 hours to reply, and you’re not charged until they accept.',
  },
  {
    title: 'Check in with photos',
    text: 'Meet your host or use their lockbox. Take the guided photos, sign the agreement on your phone, in the app or the browser, and go.',
  },
  {
    title: 'Return and review',
    text: 'Bring it back on time, with the same fuel. Take 8 return photos, hand back the keys and leave a review.',
  },
] as const;

const HOST_STEPS = [
  {
    title: 'List your ride',
    text: 'Scan the VIN, take 6 guided photos, set your price, extras and hours. About 15 minutes.',
  },
  {
    title: 'Choose who books',
    text: 'Instant book or approve each request. Every guest’s licence, phone and email are verified.',
  },
  {
    title: 'Hand over the keys',
    text: 'Check in together with photos and a signed agreement, or use a lockbox.',
  },
  {
    title: 'Get paid',
    text: 'The day after each trip ends, through Stripe. Add after-trip charges for fuel, km, cleaning or late returns.',
  },
] as const;

function Reveal({ children, className = '' }: { children: ReactNode; className?: string }) {
  const ref = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={`mkt-rv ${className}`.trim()}>
      {children}
    </div>
  );
}

function StepColumn({
  heading,
  steps,
  cta,
}: {
  heading: string;
  steps: readonly { title: string; text: string }[];
  cta: { label: string; href: string; event: string };
}) {
  return (
    <div className="mkt-card">
      <h2>{heading}</h2>
      <ol className="mkt-steps">
        {steps.map((s, i) => (
          <li key={s.title}>
            <span className="mkt-steps__n" aria-hidden>
              {i + 1}
            </span>
            <div className="mkt-steps__body">
              <b>{s.title}</b>
              <span>{s.text}</span>
            </div>
          </li>
        ))}
      </ol>
      <div className="mkt__actions">
        <Button
          href={cta.href}
          onClick={() => trackEvent('cta_click', { page: 'how_it_works', cta: cta.event })}
        >
          {cta.label}
        </Button>
      </div>
    </div>
  );
}

export default function HowItWorksPage() {
  const peaceRef = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const el = peaceRef.current;
    if (!el) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      el.querySelectorAll('.mkt-rv').forEach((n) => n.classList.add('is-in'));
    }
  }, []);

  return (
    <PageShell>
      <PageMeta
        title="How Rent Your Ride Works | Guests and hosts"
        description="From search to the open road — how guests book and how hosts list, hand over keys and get paid the day after each trip."
        canonical={`${SITE_ORIGIN}/how-it-works`}
        jsonLd={breadcrumbLd([{ name: 'How it works', path: '/how-it-works' }])}
      />
      <div className="mkt">
        <header className="mkt__hero">
          <p className="mkt__eyebrow">How it works</p>
          <h1 className="mkt__title">
            From search to the <span className="mkt-mark">open road</span>
          </h1>
          <p className="mkt__lead">
            Rent a car from people near you, or put your own ride to work. Here’s how a trip goes,
            for guests and for hosts.
          </p>
        </header>

        <div className="mkt-grid-2">
          <Reveal>
            <StepColumn
              heading="For guests"
              steps={GUEST_STEPS}
              cta={{ label: 'Find a ride', href: '/find-your-car', event: 'find_ride' }}
            />
          </Reveal>
          <Reveal>
            <StepColumn
              heading="For hosts"
              steps={HOST_STEPS}
              cta={{ label: 'List your ride', href: '/host', event: 'list_ride' }}
            />
          </Reveal>
        </div>

        <section className="mkt-band" ref={peaceRef} aria-labelledby="peace-title">
          <h2 id="peace-title">Peace of mind on every trip</h2>
          <p className="mkt__lead" style={{ color: 'inherit' }}>
            Licence verification with Didit, photos at both ends (10 at check-in, 8 at return), a
            signed rental agreement, and Udrive coverage.{' '}
            <a href="/insurance">Protection and insurance</a>
          </p>
          <div className="mkt-stats">
            <Reveal>
              <div className="mkt-stat">
                <strong>10%</strong>
                <span>Guest trip fee on the trip price. Prices you see include fees.</span>
              </div>
            </Reveal>
            <Reveal>
              <div className="mkt-stat">
                <strong>75%</strong>
                <span>Hosts keep of the daily price, plus 100% of extras and after-trip charges.</span>
              </div>
            </Reveal>
            <Reveal>
              <div className="mkt-stat">
                <strong>24 h</strong>
                <span>
                  Free cancellation more than 24 hours before pickup.{' '}
                  <a href="/terms-conditions?section=cancelation">Cancellation policy</a>
                </span>
              </div>
            </Reveal>
          </div>
        </section>

        <section className="mkt-card">
          <h2>Better in the app</h2>
          <p>
            Check-in photos, live trip updates and pushes. The website does everything too,
            including check-in on your phone’s browser.
          </p>
          <div className="mkt__actions">
            <a href={APP_STORE_URL} aria-label="Download on the App Store">
              <AppStoreBadge />
            </a>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
