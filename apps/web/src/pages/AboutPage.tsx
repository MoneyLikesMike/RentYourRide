import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, PageShell, PinIcon, ShieldCheckIcon, TruckIcon } from '../components/ui';
import { trackEvent } from '../utils/analytics';

const CARDS = [
  {
    title: 'A diverse selection',
    text: 'Everyday rides, SUVs, trucks and the odd luxury car, from local hosts.',
    icon: <TruckIcon size={22} />,
  },
  {
    title: 'A trusted community',
    text: 'Verified guests and hosts, honest reviews and real people to help.',
    icon: <ShieldCheckIcon size={22} />,
  },
  {
    title: 'Local to the Prairies',
    text: 'Built in Winnipeg, serving Manitoba and Saskatchewan.',
    icon: <PinIcon size={22} />,
  },
] as const;

export default function AboutPage() {
  return (
    <PageShell>
      <PageMeta
        title="About Rent Your Ride | Peer-to-peer car rental"
        description="Rent Your Ride connects hosts and travellers across Manitoba and Saskatchewan — a diverse selection, a trusted community, built in Winnipeg."
        canonical={`${SITE_ORIGIN}/about`}
        jsonLd={[
          breadcrumbLd([{ name: 'About', path: '/about' }]),
          {
            '@context': 'https://schema.org',
            '@type': 'Organization',
            name: 'RentYourRide Ltd.',
            url: SITE_ORIGIN,
            email: 'support@rentyourride.ca',
            telephone: '+1-204-977-7677',
            address: {
              '@type': 'PostalAddress',
              addressLocality: 'Winnipeg',
              addressRegion: 'MB',
              addressCountry: 'CA',
            },
          },
        ]}
      />
      <div className="mkt mkt--banded mkt--about">
        <header className="mkt__intro mkt__intro--about">
          <div className="mkt-host-hero">
            <div>
              <p className="mkt__eyebrow">About us</p>
              <h1 className="mkt__title">
                Experience more, <span className="mkt-mark">together</span>.
              </h1>
              <p className="mkt__lead">
                Rent Your Ride is a peer-to-peer vehicle sharing platform that gives travellers a
                cost-effective, diverse selection of vehicles, and lets hosts earn from the cars they
                already have.
              </p>
            </div>
            <img
              className="mkt-about-photo"
              src="/list-ride/examples/front.jpeg"
              alt="A Rent Your Ride host’s car"
              width={640}
              height={340}
            />
          </div>
        </header>

        <section className="mkt-grid-2">
          <div>
            <h2>Our mission</h2>
            <p className="mkt__lead">Change the rental industry through innovation and sharing.</p>
          </div>
          <div className="mkt-prose">
            <p>
              We connect hosts with people who are looking to rent a vehicle, while providing
              world-class service. The sharing economy is growing quickly — from your phone you can
              rent someone’s home in another country or book a ride nearby. You can start hosting in
              minutes and earn money from sharing a car.
            </p>
            <p>So why not make renting vehicles that easy?</p>
          </div>
        </section>

        <div className="mkt-grid-3">
          {CARDS.map((c) => (
            <div key={c.title} className="mkt-card mkt-value-card">
              <span className="mkt-value-card__icon" aria-hidden="true">
                {c.icon}
              </span>
              <h3>{c.title}</h3>
              <p>{c.text}</p>
            </div>
          ))}
        </div>

        <section className="mkt-band">
          <h2>Questions, partnerships or press?</h2>
          <p className="mkt__lead" style={{ color: 'inherit' }}>
            We’d love to hear from you.
          </p>
          <div className="mkt__actions">
            <Button
              href="/contact"
              onClick={() => trackEvent('cta_click', { page: 'about', cta: 'contact' })}
            >
              Contact us
            </Button>
            <Button variant="secondary" href="/news">
              Read our news
            </Button>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
