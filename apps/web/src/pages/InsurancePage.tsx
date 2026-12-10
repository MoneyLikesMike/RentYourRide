import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listHelpArticles, type Article } from '../api/articles';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, PageShell } from '../components/ui';
import { articleBlurb } from './help/helpUtils';

const ON_EVERY = [
  {
    title: 'Verified drivers',
    text: 'Licence, phone and email are checked before anyone can book. Minimum age 18; hosts can set a higher age.',
  },
  {
    title: 'Photos at both ends',
    text: '10 photos at check-in and 8 at return, with the odometer and fuel.',
  },
  {
    title: 'Signed agreement',
    text: 'The guest signs at check-in. Hosts agree when they accept the request or turn on instant book.',
  },
  {
    title: 'Help with disputes',
    text: 'Ask for help within 48 hours of an after-trip charge.',
  },
] as const;

function isInsuranceFaqArticle(article: Article): boolean {
  const hay = `${article.slug} ${article.title} ${article.summary}`.toLowerCase();
  return (
    hay.includes('insurance') ||
    hay.includes('damage') ||
    hay.includes('after-trip') ||
    hay.includes('after trip')
  );
}

export default function InsurancePage() {
  const [faq, setFaq] = useState<Article[]>([]);

  useEffect(() => {
    let active = true;
    listHelpArticles({ limit: 60 })
      .then((rows) => {
        if (!active) return;
        const matched = (Array.isArray(rows) ? rows : []).filter(isInsuranceFaqArticle);
        setFaq(matched.slice(0, 6));
      })
      .catch(() => {
        if (active) setFaq([]);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PageShell>
      <PageMeta
        title="Protection and insurance | Rent Your Ride"
        description="Udrive coverage in Manitoba and Saskatchewan, photos at both ends, a signed agreement, and what to do if there’s damage."
        canonical={`${SITE_ORIGIN}/insurance`}
        jsonLd={breadcrumbLd([{ name: 'Protection and insurance', path: '/insurance' }])}
      />
      <div className="mkt mkt--banded">
        <header className="mkt__intro">
          <p className="mkt__eyebrow">Protection</p>
          <h1 className="mkt__title">
            You’re <span className="mkt-mark">covered</span> on every trip
          </h1>
          <p className="mkt__lead">
            Manitoba and Saskatchewan trips use Udrive peer-to-peer coverage, plus verification,
            photos and a signed rental agreement.
          </p>
        </header>

        <div className="mkt-grid-2">
          <div className="mkt-card">
            <h2>Manitoba (Udrive)</h2>
            <p>Vehicle value up to $50,000 (can be increased).</p>
            <p>Liability $200,000.</p>
            <p>Deductible $500 — paid by the guest if there’s damage.</p>
            <p>Damage claims go through Manitoba Public Insurance.</p>
          </div>
          <div className="mkt-card">
            <h2>Saskatchewan (Udrive)</h2>
            <p>Vehicle value up to $50,000 (can be increased).</p>
            <p>Liability $200,000.</p>
            <p>Deductible $700 — paid by the guest if there’s damage.</p>
          </div>
        </div>

        <section className="mkt-band" aria-labelledby="every-title">
          <h2 id="every-title">On every trip</h2>
          <div className="mkt-topic-grid">
            {ON_EVERY.map((item) => (
              <div key={item.title} className="mkt-card">
                <h3>{item.title}</h3>
                <p>{item.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mkt-card" aria-labelledby="damage-title">
          <h2 id="damage-title">If there’s damage</h2>
          <ol className="mkt-steps">
            <li>
              <span className="mkt-steps__n">1</span>
              <div className="mkt-steps__body">
                <b>Call 911</b>
                <span>If anyone is hurt or you’re not safe.</span>
              </div>
            </li>
            <li>
              <span className="mkt-steps__n">2</span>
              <div className="mkt-steps__body">
                <b>Get somewhere safe</b>
                <span>Turn on your hazard lights. Take photos of the scene, plates and vehicles.</span>
              </div>
            </li>
            <li>
              <span className="mkt-steps__n">3</span>
              <div className="mkt-steps__body">
                <b>Call Rent Your Ride</b>
                <span>
                  <a href="tel:+12049777677">204-977-7677</a> for trips happening now.
                </span>
              </div>
            </li>
            <li>
              <span className="mkt-steps__n">4</span>
              <div className="mkt-steps__body">
                <b>Report in the trip</b>
                <span>
                  Add photos from Help → Accident or breakdown, or from your trip when signed in.
                </span>
              </div>
            </li>
          </ol>
          <div className="mkt__actions">
            <Button href="/help/accident">Accident or breakdown</Button>
            <Button variant="secondary" href="/help">
              Help centre
            </Button>
          </div>
        </section>

        <section className="mkt-card" id="faq" aria-labelledby="ins-faq">
          <h2 id="ins-faq">Common questions</h2>
          <p>
            Cancellations are free more than 24 hours before pickup. Within 24 hours, a late
            cancellation keeps one day on trips of two days or more (or half the trip price on a
            shorter one), plus half of any delivery fee; the rest, including the trip fee, is
            refunded. During a trip there is no refund for unused days. Full detail is in the{' '}
            <Link to="/terms-conditions?section=cancelation">cancellation policy</Link>. Hosts who
            cancel give the guest a full refund; the host may pay a fee and the listing may get an
            automated review.
          </p>
          {faq.length ? (
            <ul className="mkt-article-list">
              {faq.map((article) => (
                <li key={article.slug}>
                  <Link to={`/help/article/${article.slug}`}>
                    {article.title}
                    <span>{articleBlurb(article)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p>
              More answers live in the <Link to="/help">Help centre</Link> (insurance, damage and
              after-trip charges).
            </p>
          )}
        </section>
      </div>
    </PageShell>
  );
}
