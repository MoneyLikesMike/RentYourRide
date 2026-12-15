import { useEffect, useRef, type ReactNode } from 'react';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, CalendarIcon, CameraIcon, KeyIcon, PageShell, SearchIcon, TagIcon, TruckIcon } from '../components/ui';
import { AppStoreBadge } from '../components/StoreBadges';
import { APP_STORE_URL } from '../constants/appStore';
import { trackEvent } from '../utils/analytics';
import { useReveal } from '../hooks/useReveal';

const GUEST_STEPS = [
  {
    title: 'Find your ride',
    text: 'Search by city and dates and see cars, SUVs and trucks from hosts around you. Prices include all fees.',
    icon: <SearchIcon size={20} />,
  },
  {
    title: 'Book in minutes',
    text: 'Instant book, or send a request. Hosts have up to 8 hours to reply, and you’re not charged until they accept.',
    icon: <CalendarIcon size={20} />,
  },
  {
    title: 'Check in with photos',
    text: 'Meet your host or use their lockbox. Take the guided photos, sign the agreement on your phone, in the app or the browser, and go.',
    icon: <CameraIcon size={20} />,
  },
  {
    title: 'Return and review',
    text: 'Bring it back on time, with the same fuel. Take 8 return photos, hand back the keys and leave a review.',
    icon: <KeyIcon size={20} />,
  },
] as const;

const HOST_STEPS = [
  {
    title: 'List your ride',
    text: 'Scan the VIN, take 6 guided photos, set your price, extras and hours. About 15 minutes.',
    icon: <TruckIcon size={20} />,
  },
  {
    title: 'Choose who books',
    text: 'Instant book or approve each request. Every guest’s licence, phone and email are verified.',
    icon: <TagIcon size={20} />,
  },
  {
    title: 'Hand over the keys',
    text: 'Check in together with photos and a signed agreement, or use a lockbox.',
    icon: <KeyIcon size={20} />,
  },
  {
    title: 'Get paid',
    text: 'The day after each trip ends, through Stripe. Add after-trip charges for fuel, km, cleaning or late returns. Late-return charges are pre-filled for you on the return check. You decide whether to send them.',
    icon: <CalendarIcon size={20} />,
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

function StepRow({
  heading,
  steps,
  cta,
}: {
  heading: string;
  steps: readonly { title: string; text: string; icon: ReactNode }[];
  cta: { label: string; href: string; event: string };
}) {
  return (
    <section>
      <div className="mkt-section-head">
        <h2>{heading}</h2>
        <Button
          href={cta.href}
          onClick={() => trackEvent('cta_click', { page: 'how_it_works', cta: cta.event })}
        >
          {cta.label}
        </Button>
      </div>
      <div className="mkt-step-cards">
        {steps.map((s, i) => (
          <Reveal key={s.title}>
            <article className="mkt-step-card">
              <span className="mkt-step-card__icon" aria-hidden="true">
                {s.icon}
              </span>
              <span className="mkt-step-card__n" aria-hidden="true">
                {String(i + 1).padStart(2, '0')}
              </span>
              <b>{s.title}</b>
              <span className="acct-muted" style={{ font: '600 14px/1.5 var(--ui-font)', color: 'var(--ui-text-2)' }}>
                {s.text}
              </span>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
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
      <div className="mkt mkt--banded mkt--how">
        <header className="mkt__intro">
          <p className="mkt__eyebrow">How it works</p>
          <h1 className="mkt__title">
            From search to the <span className="mkt-mark">open road</span>
          </h1>
          <p className="mkt__lead">
            Rent a car from people near you, or put your own ride to work. Here’s how a trip goes,
            for guests and for hosts.
          </p>
        </header>

        <StepRow
          heading="For guests"
          steps={GUEST_STEPS}
          cta={{ label: 'Find a ride', href: '/find-your-car', event: 'find_ride' }}
        />
        <StepRow
          heading="For hosts"
          steps={HOST_STEPS}
          cta={{ label: 'List your ride', href: '/host', event: 'list_ride' }}
        />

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
