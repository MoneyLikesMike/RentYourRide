import { Link } from 'react-router-dom';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, PageShell } from '../components/ui';
import { POLICY_COPY } from '../constants/rentalPolicy.generated';

const CARDS = [
  {
    to: '/how-it-works',
    title: 'Guides',
    text: 'From search to the open road — 8 steps for guests and hosts.',
  },
  {
    to: '#faq',
    title: 'FAQ',
    text: 'Quick answers on booking, fees, payouts and protection.',
  },
  {
    to: '/insurance',
    title: 'Insurance',
    text: 'Udrive in Manitoba and Saskatchewan, and what to do if there’s damage.',
  },
] as const;

const GUEST_GUIDES = [
  { slug: 'how-booking-requests-work', title: 'How booking requests work' },
  { slug: 'instant-book', title: 'Instant book' },
  { slug: 'using-travel-credit', title: 'Using travel credit' },
  { slug: 'cancelling-a-trip-and-refunds', title: 'Cancelling a trip and refunds' },
  { slug: 'how-does-check-in-work', title: 'How does check-in work?' },
  { slug: 'what-if-i-return-the-car-late', title: 'Returning late' },
] as const;

const HOST_GUIDES = [
  { slug: 'when-do-hosts-get-paid', title: 'When do hosts get paid?' },
  { slug: 'smart-pricing', title: 'Smart pricing' },
  { slug: 'automatic-messages', title: 'Automatic messages' },
  { slug: 'after-trip-charges', title: 'After-trip charges' },
] as const;

const FAQS = [
  {
    q: 'How long do hosts have to reply?',
    a: 'Up to 8 hours, or until pickup if that’s sooner. You’re not charged until they accept.',
  },
  {
    q: 'What’s the trip fee?',
    a: 'Guests pay a 10% trip fee on the trip price after any discount. It’s refunded if the trip is cancelled under the cancellation policy. Hosts keep 75% of the daily rate; extras and delivery are paid to the host in full.',
  },
  {
    q: 'When can I cancel for free?',
    a: 'More than 24 hours before pickup. See the cancellation policy for late cancellations and host cancels.',
  },
  {
    q: 'When do hosts get paid?',
    a: 'The day after each trip ends, through Stripe. Banks usually show it within 2 business days. Weekly payouts on Mondays are available in Payout settings.',
  },
  {
    q: 'How does check-in work?',
    a: 'On your phone, in the app or the browser: guided photos, then the guest signs the rental agreement.',
  },
  {
    q: 'What’s the minimum age?',
    a: '18. Hosts can set a higher age on their listing.',
  },
  {
    q: 'How does insurance work?',
    a: 'Manitoba and Saskatchewan use Udrive. See Protection and insurance for deductibles and liability.',
  },
  {
    q: 'What if I return the ride late?',
    a: `${POLICY_COPY.graceNote} After that, a late return costs half a day or a full day, plus fees. ${POLICY_COPY.lateReturnHostCharges}`,
  },
  {
    q: 'Can I extend my trip?',
    a: `Yes. Ask your host in the app or on the website, ideally before the trip ends. ${POLICY_COPY.lateExtensionRule}`,
  },
  {
    q: 'What if I book the same ride again while I still have it?',
    a: POLICY_COPY.autoExtendRule,
  },
  {
    q: 'What are after-trip charges?',
    a: `Hosts can charge for kilometres, fuel, cleaning, smoking or pets, tickets and late returns. ${POLICY_COPY.paymentMethodsRule}`,
  },
  {
    q: 'How do taxes work for hosts?',
    a: 'We send hosts and the CRA a yearly earnings summary. Add a SIN or business number (and GST/HST if registered) in Payout settings.',
  },
] as const;

export default function LearnPage() {
  return (
    <PageShell>
      <PageMeta
        title="Learn | Guides, FAQ and insurance"
        description="Everything you need to know about booking, hosting, fees and protection on Rent Your Ride."
        canonical={`${SITE_ORIGIN}/learn`}
        jsonLd={breadcrumbLd([{ name: 'Learn', path: '/learn' }])}
      />
      <div className="mkt mkt--banded">
        <header className="mkt__intro">
          <p className="mkt__eyebrow">Learn</p>
          <h1 className="mkt__title">
            Everything you need to <span className="mkt-mark">know</span>
          </h1>
          <p className="mkt__lead">
            Guides for guests and hosts, common questions, and where to read the full Help articles.
          </p>
        </header>

        <div className="mkt-topic-grid">
          {CARDS.map((c) => (
            <Link key={c.title} to={c.to} className="mkt-topic">
              {c.title}
              <span>{c.text}</span>
            </Link>
          ))}
        </div>

        <div className="mkt-grid-2">
          <section className="mkt-card">
            <h2>Guides for guests</h2>
            <ul className="mkt-article-list">
              {GUEST_GUIDES.map((g) => (
                <li key={g.slug}>
                  <Link to={`/help/article/${g.slug}`}>{g.title}</Link>
                </li>
              ))}
            </ul>
          </section>
          <section className="mkt-card">
            <h2>Guides for hosts</h2>
            <ul className="mkt-article-list">
              {HOST_GUIDES.map((g) => (
                <li key={g.slug}>
                  <Link to={`/help/article/${g.slug}`}>{g.title}</Link>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <section className="mkt-card" id="faq" aria-labelledby="learn-faq">
          <h2 id="learn-faq">FAQ</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {FAQS.map((f) => (
              <div key={f.q}>
                <b style={{ display: 'block', marginBottom: 4 }}>{f.q}</b>
                <p style={{ margin: 0 }}>{f.a}</p>
              </div>
            ))}
          </div>
          <div className="mkt__actions">
            <Button href="/help">Visit the Help centre</Button>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
