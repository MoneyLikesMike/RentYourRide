import { Link } from 'react-router-dom';
import { APP_STORE_URL } from '../../constants/appStore';
import { APP_STORE_FIVE_STAR_REVIEWS } from '../../content/appStoreReviews';
import { AppStoreBadge } from '../StoreBadges';

const ArrowRight = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

/* ---------------------------------------------------------------- Coverage */

const PROOFS: Array<{ label: string; angle: number; icon: JSX.Element }> = [
  {
    label: 'Verified guests',
    angle: 20,
    icon: (
      <>
        <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
        <path d="M9 12l2 2 4-4" />
      </>
    ),
  },
  {
    label: 'Photos at both ends',
    angle: 110,
    icon: (
      <>
        <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
        <circle cx="12" cy="13" r="3.5" />
      </>
    ),
  },
  {
    label: 'Signed agreement',
    angle: 200,
    icon: (
      <>
        <path d="M7 3h7l5 5v13H7z" />
        <path d="M14 3v5h5M10 13h6M10 17h6" />
      </>
    ),
  },
  {
    label: 'Real people to help',
    angle: 290,
    icon: <path d="M5 18l-1 3 4-2h9a3 3 0 0 0 3-3V8a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v7" />,
  },
];

const STATS: Array<[string, string]> = [
  ['10', 'check-in photos on every trip'],
  ['8', 'return photos, odometer and fuel'],
  ['$200k', 'liability with Udrive coverage'],
  ['48 h', 'to ask for help after a charge'],
];

export function Coverage() {
  return (
    <section className="hm-section hm-cover" aria-labelledby="hm-cover-h">
      <div className="hm-wrap hm-cover__grid">
        <div className="hm-cover__art-wrap" aria-hidden="true">
          <div className="hm-cover__art">
            <div className="hm-cover__glow" />
            <svg width="440" height="440" viewBox="0 0 440 440" className="hm-cover__svg">
              <ellipse cx="220" cy="286" rx="150" ry="14" className="hm-cover__shadow" />
              <g transform="translate(70 196)">
                <path d="M10 64 L22 38 Q32 22 54 19 L98 15 Q118 -4 148 -6 L190 -6 Q216 -4 232 15 L256 21 Q278 27 282 49 L284 64 Z" className="hm-car__body" />
                <path d="M104 15 Q120 2 146 0 L170 0 L170 15 Z M178 0 L190 0 Q210 2 222 15 L178 15 Z" className="hm-car__glass" />
                <circle cx="66" cy="66" r="20" className="hm-car__tyre" />
                <circle cx="66" cy="66" r="8" className="hm-car__hub" />
                <circle cx="226" cy="66" r="20" className="hm-car__tyre" />
                <circle cx="226" cy="66" r="8" className="hm-car__hub" />
                <rect x="262" y="34" width="14" height="6" rx="3" className="hm-car__light" />
              </g>
              <path d="M64 270 C64 150 130 80 220 80 C310 80 376 150 376 270" className="hm-shield__line" />
              <path d="M64 270 C64 150 130 80 220 80 C310 80 376 150 376 270" className="hm-shield__fill" />
              <circle cx="220" cy="80" r="22" className="hm-shield__badge" />
              <path d="M210 80l7 7 13-14" className="hm-shield__tick" />
            </svg>
            <div className="hm-orbit">
              {PROOFS.map((p) => (
                <div key={p.label} className="hm-orbit__arm" style={{ transform: `rotate(${p.angle}deg)` }}>
                  <div className="hm-orbit__pos" style={{ transform: `translateX(-50%) rotate(${-p.angle}deg)` }}>
                    <div className="hm-orbit__counter">
                      <span className="hm-proof">
                        <span className="hm-proof__icon">
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            {p.icon}
                          </svg>
                        </span>
                        {p.label}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="hm-cover__copy">
          <span className="hm-eyebrow">Peace of mind</span>
          <h2 className="hm-h2" id="hm-cover-h">
            <span className="hm-hl">Don’t worry,</span> we’ve got you covered
          </h2>
          <p className="hm-lead">
            We want the Rent Your Ride community to be safe for guests and hosts. Every trip has coverage options and a clear record: verified guests, timestamped photos at pickup and return, and an agreement you both sign.
          </p>
          <div className="hm-stats">
            {STATS.map(([big, small]) => (
              <div key={big} className="hm-stat">
                <b>{big}</b>
                <span>{small}</span>
              </div>
            ))}
          </div>
          <div>
            <Link to="/insurance" className="hm-btn hm-btn--fill">
              <ArrowRight size={18} />
              Protection and insurance
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------- Split cards + app band */

type CardsProps = {
  rentPhoto: string | null;
  listPhoto: string | null;
  onList: () => void;
};

export function SplitCards({ rentPhoto, listPhoto, onList }: CardsProps) {
  return (
    <section className="hm-section hm-cards">
      <div className="hm-wrap">
        <div className="hm-cards__grid">
          <Link to="/find-your-car" className="hm-card hm-card--rent">
            {rentPhoto ? <img className="hm-card__img" src={rentPhoto} alt="" loading="lazy" /> : null}
            <span className="hm-card__shade" />
            <span className="hm-card__text">
              <span className="hm-eyebrow hm-eyebrow--warm">Rent a ride</span>
              <b>Up to 35% less than the rental counter</b>
              <span className="hm-card__sub">Everyday cars, SUVs and trucks from people near you, with delivery if you need it.</span>
              <span className="hm-card__cta hm-card__cta--primary">
                Find a ride
                <ArrowRight />
              </span>
            </span>
          </Link>
          <button type="button" className="hm-card hm-card--list" onClick={onList}>
            {listPhoto ? <img className="hm-card__img" src={listPhoto} alt="" loading="lazy" /> : null}
            <span className="hm-card__shade" />
            <span className="hm-card__text">
              <span className="hm-eyebrow hm-eyebrow--warm">List your ride</span>
              <b>Pay off your car loan faster</b>
              <span className="hm-card__sub">List your ride and start earning. Hosts earn up to $600 a month, paid the day after each trip.</span>
              <span className="hm-card__cta hm-card__cta--light">
                Start earning
                <ArrowRight />
              </span>
            </span>
          </button>
        </div>

        <div className="hm-band">
          <div className="hm-band__copy">
            <b>Get started today</b>
            <span>Book, message and check in on the go. Everything works on the website too.</span>
          </div>
          <div className="hm-band__get">
            <a href={APP_STORE_URL} className="hm-band__badge" target="_blank" rel="noopener noreferrer">
              <AppStoreBadge className="hm-band__badge-img" />
            </a>
            <img
              className="hm-band__qr"
              src="/home/app-store-qr.svg"
              width="86"
              height="86"
              alt="QR code that opens Rent Your Ride in the App Store"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- Reviews */

const ROW_A = [2, 1, 11, 29, 22];
const ROW_B = [18, 25, 30, 20, 9];

const Star = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 4l2.4 5 5.4.6-4 3.7 1.1 5.4L12 16l-4.9 2.7 1.1-5.4-4-3.7 5.4-.6z" className="hm-star" />
  </svg>
);

function pick(indices: number[]) {
  return indices.map((i) => APP_STORE_FIVE_STAR_REVIEWS[i]).filter(Boolean);
}

function Row({ items, reverse }: { items: ReturnType<typeof pick>; reverse?: boolean }) {
  // Two copies side by side so the -50% loop is seamless; the second copy is hidden from assistive tech.
  return (
    <div className="hm-marq-mask">
      <div className={`hm-marq${reverse ? ' hm-marq--r' : ''}`}>
        {[0, 1].map((copy) => (
          <div key={copy} className="hm-marq__set" style={{ display: 'contents' }} aria-hidden={copy === 1 ? 'true' : undefined}>
            {items.map((r) => (
              <figure className="hm-review" key={`${copy}-${r.author}`}>
                <span className="hm-review__stars" role="img" aria-label="5 out of 5 stars">
                  <Star />
                  <Star />
                  <Star />
                  <Star />
                  <Star />
                </span>
                <b>{r.title}</b>
                <blockquote>“{r.body}”</blockquote>
                <figcaption>{r.author} · App Store</figcaption>
              </figure>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Reviews() {
  return (
    <section className="hm-section hm-reviews" aria-labelledby="hm-reviews-h">
      <div className="hm-wrap hm-reviews__head">
        <span className="hm-eyebrow">Community</span>
        <h2 className="hm-h2 hm-h2--center" id="hm-reviews-h">
          <span className="hm-hl">Experiences</span> from our community
        </h2>
        <p className="hm-lead hm-lead--center">
          Real stories from hosts and guests who are earning extra cash, finding the perfect ride, and connecting, one trip at a time.
        </p>
      </div>
      <Row items={pick(ROW_A)} />
      <Row items={pick(ROW_B)} reverse />
    </section>
  );
}
