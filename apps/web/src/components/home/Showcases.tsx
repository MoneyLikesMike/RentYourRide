import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { CheckIcon, SearchIcon } from '../ui/icons';

/*
 * Guest and host showcases. One 15 s CSS timeline per showcase (keyframes sc-* in home-ui.css);
 * steps and scenes are offset with a negative animation delay (--sc-d). Scenes show real ride
 * photos from the listings the page already loads, with the board's sample names where a
 * section needs a person (host scenes).
 */

export type Ride = { title: string; price: number; photo: string | null };

/** Sample rides for the phone scene when the listings call returns fewer than three. */
const SAMPLE_RIDES: Ride[] = [
  { title: '2018 Ford Focus', price: 60, photo: null },
  { title: '2017 Ford Escape', price: 58, photo: null },
  { title: '2023 Chevrolet Malibu', price: 55, photo: null },
];

export function pickRides(rides: Ride[]): Ride[] {
  const out = rides.slice(0, 3);
  for (let i = out.length; i < 3; i++) out.push(SAMPLE_RIDES[i]!);
  return out;
}

const delay = (s: number): CSSProperties =>
  ({ '--sc-d': `${s}s` }) as CSSProperties;

function Photo({ src, pos }: { src: string | null | undefined; pos?: string }) {
  if (!src) return null;
  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className="hm-photo"
      style={pos ? { objectPosition: pos } : undefined}
    />
  );
}

type Step = { title: string; body: string };

/** Step n lights up while scene n plays (scenes are offset by the same amounts). */
const STEP_DELAYS = [0, -10, -5];

function Steps({ steps }: { steps: Step[] }) {
  return (
    <ol className="hm-steps">
      {steps.map((s, i) => (
        <li key={s.title} className="hm-step" style={delay(STEP_DELAYS[i] ?? 0)}>
          <b className="hm-step__dot" aria-hidden="true">
            {i + 1}
          </b>
          <div className="hm-step__text">
            <h3>{s.title}</h3>
            <p>{s.body}</p>
          </div>
          <span className="hm-step__track" aria-hidden="true">
            <span className="hm-step__bar" />
          </span>
        </li>
      ))}
    </ol>
  );
}

const CAR_OUTLINE =
  'M18 118 L30 92 Q40 74 64 70 L108 66 Q128 44 158 42 L200 42 Q226 44 242 66 L266 72 Q288 78 292 100 L294 118';

function ShieldCheck({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function TagIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12V4h8l10 10-8 8z" />
      <circle cx="7.5" cy="7.5" r="1.5" />
    </svg>
  );
}

function BoltBadge() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M13.2 2.6 4.8 13.8h6.3l-1.3 7.6 8.4-11.2h-6.3z" className="hm-bolt" />
    </svg>
  );
}

/* ------------------------------------------------------------------ Guests */

type GuestProps = {
  rides: Ride[];
  onSeeHow: () => void;
};

export function GuestShowcase({ rides, onSeeHow }: GuestProps) {
  const [a, b, c] = pickRides(rides);
  const subtotal = (b!.price || 0) * 2;
  const fee = Math.round(subtotal * 10) / 100;
  const money = (n: number) => `$${n.toFixed(2)}`;

  return (
    <section className="hm-section hm-showcase" aria-labelledby="hm-guests-h">
      <div className="hm-wrap hm-split">
        <div className="hm-split__copy">
          <span className="hm-eyebrow">For guests</span>
          <h2 className="hm-h2" id="hm-guests-h">
            Unique experiences, <span className="hm-hl">made easy</span>
          </h2>
          <Steps
            steps={[
              {
                title: 'Find your perfect ride',
                body: 'Filter by dates, price, features and more, and choose from a diverse selection of vehicles from local hosts.',
              },
              {
                title: 'Book in minutes',
                body: 'Instant book or send a request, message your host, and add delivery, prepaid fuel or unlimited kilometres.',
              },
              {
                title: 'Check in and hit the road',
                body: 'Guided photos and a quick signature on your phone, in the app or the browser. Grab the keys and go.',
              },
            ]}
          />
          <div className="hm-actions">
            <Link to="/find-your-car" className="hm-btn hm-btn--primary">
              <SearchIcon size={18} />
              Find a ride
            </Link>
            <button type="button" className="hm-btn hm-btn--fill" onClick={onSeeHow}>
              See how it works
            </button>
          </div>
        </div>

        <div className="hm-split__visual" aria-hidden="true">
          <div className="hm-phone-wrap">
            <div className="hm-phone">
              <div className="hm-phone__bezel">
                <div className="hm-phone__screen">
                  {/* Scene 1: search results appear */}
                  <div className="hm-scene hm-sc-1" style={delay(0)}>
                    <div className="hm-ph-search">
                      <b className="hm-ph-title">Where to?</b>
                      <span className="hm-ph-bar">
                        <SearchIcon size={16} />
                        <span className="hm-ph-type">Winnipeg,</span>
                        <span className="hm-ph-dates">Any dates</span>
                      </span>
                      <span className="hm-ph-count">RIDES NEAR YOU</span>
                      {[a, b, c].map((r, i) => (
                        <div
                          key={i}
                          className="hm-ph-card"
                          style={{ ...delay(0), '--o': `${0.6 + i * 0.3}s` } as CSSProperties}
                        >
                          <Photo src={r!.photo} />
                          <span className="hm-ph-shade" />
                          <span className="hm-ph-bolt ui-glass">
                            <BoltBadge />
                          </span>
                          <span className="hm-ph-name">{r!.title}</span>
                          <span className="hm-ph-price ui-glass">
                            ${r!.price}
                            <span>/day</span>
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Scene 2: Book instantly, "You're booked!" */}
                  <div className="hm-scene hm-sc-2" style={delay(-10)}>
                    <div className="hm-ph-hero">
                      <Photo src={b!.photo} />
                    </div>
                    <div className="hm-ph-detail">
                      <b className="hm-ph-ridetitle">{b!.title}</b>
                      <span className="hm-ph-meta">Instant book</span>
                      <div className="hm-ph-quote">
                        <span>
                          <span>
                            ${b!.price} × 2 days
                          </span>
                          <span>{money(subtotal)}</span>
                        </span>
                        <span>
                          <span>Trip fee</span>
                          <span>{money(fee)}</span>
                        </span>
                        <span className="hm-ph-total">
                          <span>Total</span>
                          <span>{money(subtotal + fee)}</span>
                        </span>
                      </div>
                      <span className="hm-ph-cta">
                        Book instantly
                        <span className="hm-ph-ripple" />
                      </span>
                    </div>
                    <div className="hm-ph-toast">
                      <span className="hm-ph-toast__tick">
                        <CheckIcon size={16} />
                      </span>
                      <span>
                        <b>You’re booked!</b>
                        <span>Pickup is confirmed</span>
                      </span>
                    </div>
                  </div>

                  {/* Scene 3: check-in camera */}
                  <div className="hm-scene hm-sc-3" style={delay(-5)}>
                    <div className="hm-cam">
                      <b>3 of 10 · Driver side</b>
                      <div className="hm-cam__frame">
                        <svg width="270" height="190" viewBox="0 0 310 170">
                          <path d={CAR_OUTLINE} className="hm-cam__line" style={{ ...delay(-5) }} />
                          <circle cx="82" cy="122" r="22" className="hm-cam__line hm-cam__line--b" />
                          <circle cx="234" cy="122" r="22" className="hm-cam__line hm-cam__line--b" />
                          <path d="M6 144 H304" className="hm-cam__ground" />
                        </svg>
                        <i className="hm-corner hm-corner--tl" />
                        <i className="hm-corner hm-corner--tr" />
                        <i className="hm-corner hm-corner--bl" />
                        <i className="hm-corner hm-corner--br" />
                        <span className="hm-cam__scan" />
                      </div>
                      <span className="hm-cam__hint">Fit the whole side in the outline</span>
                      <div className="hm-cam__thumbs">
                        {Array.from({ length: 10 }).map((_, i) => (
                          <span
                            key={i}
                            className={i < 3 ? 'is-anim' : undefined}
                            style={i < 3 ? ({ '--o': `${i * 0.12}s` } as CSSProperties) : undefined}
                          />
                        ))}
                      </div>
                      <span className="hm-cam__shutter">
                        <span />
                      </span>
                      <span className="hm-cam__flash" />
                    </div>
                  </div>
                </div>
                <span className="hm-phone__island" />
              </div>
            </div>
            <span className="hm-float hm-float--a">
              <span className="hm-float__icon">
                <ShieldCheck />
              </span>
              Every guest verified
            </span>
            <span className="hm-float hm-float--b">
              <span className="hm-float__icon hm-float__icon--warm">
                <TagIcon />
              </span>
              Up to 35% less
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- Hosts */

type HostProps = {
  photos: Array<string | null>;
  onList: () => void;
};

const HOST_STEPS = ['Your ride', 'Photos', 'Describe it', 'Price', 'Extras', 'Hours', 'Booking', 'Get paid'];
const MONTHS: Array<[string, number]> = [
  ['Jul', 63],
  ['Aug', 87],
  ['Sep', 75],
  ['Oct', 111],
  ['Nov', 99],
  ['Dec', 150],
];

export function HostShowcase({ photos, onList }: HostProps) {
  return (
    <section className="hm-section hm-section--tint hm-host" aria-labelledby="hm-hosts-h">
      <div className="hm-wrap hm-split hm-split--host">
        <div className="hm-split__visual" aria-hidden="true">
          <div className="hm-browser-wrap">
            <div className="hm-browser">
              <div className="hm-browser__bar">
                <i />
                <i />
                <i />
                <span className="hm-browser__url">
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="5" y="11" width="14" height="10" rx="3" />
                    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
                  </svg>
                  rentyourride.ca/profile/your-rides
                </span>
              </div>
              <div className="hm-browser__body">
                {/* Scene 1: photos drop in, smart pricing slides */}
                <div className="hm-scene hm-sc-1 hm-hscene" style={delay(0)}>
                  <div className="hm-hs1">
                    <div className="hm-hs1__nav">
                      {HOST_STEPS.map((s, i) => (
                        <span key={s} className={i === 0 ? 'is-done' : i === 1 ? 'is-on' : undefined}>
                          {i === 0 ? <CheckIcon size={12} /> : null}
                          {s}
                        </span>
                      ))}
                    </div>
                    <div className="hm-hs1__main">
                      <span className="hm-hs1__step">Step 2 of 8</span>
                      <b className="hm-hs1__title">Show it off</b>
                      <div className="hm-hs1__grid">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <span
                            key={i}
                            style={{ ...delay(0), '--o': `${i * 0.35}s` } as CSSProperties}
                          >
                            <Photo
                              src={photos[i % Math.max(1, photos.length)] ?? null}
                              pos={`${i * 20}% 50%`}
                            />
                          </span>
                        ))}
                      </div>
                      <div className="hm-hs1__price">
                        <span>
                          <span>Smart pricing</span>
                          <span>$54 – $66 a day</span>
                        </span>
                        <span className="hm-hs1__range">
                          <span />
                          <i />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Scene 2: request accepted */}
                <div className="hm-scene hm-sc-2 hm-hscene" style={delay(-10)}>
                  <div className="hm-hs2">
                    <span className="hm-hs2__label">NEEDS YOUR REPLY</span>
                    <div className="hm-hs2__card" style={{ ...delay(-10), '--o': '0.2s' } as CSSProperties}>
                      <div className="hm-hs2__who">
                        <span className="hm-hs2__avatar">A</span>
                        <span>
                          <b>Amara wants your Escape</b>
                          <span>★ 4.9 · 7 trips · Licence verified</span>
                        </span>
                        <span className="hm-hs2__left">7 h left</span>
                      </div>
                      <div className="hm-hs2__chips">
                        <span>Dec 4 – 6</span>
                        <span>Delivery both ways</span>
                        <span>Unlimited km</span>
                      </div>
                      <div className="hm-hs2__row">
                        <span>
                          <span>You earn</span>
                          <b>$347.00</b>
                        </span>
                        <span className="hm-hs2__btns">
                          <span className="hm-hs2__decline">Decline</span>
                          <span className="hm-hs2__accept">
                            <span className="hm-swap1">Accept</span>
                            <span className="hm-swap2">
                              <CheckIcon size={14} />
                              Booked
                            </span>
                          </span>
                        </span>
                      </div>
                    </div>
                    <div className="hm-hs2__toast" style={{ ...delay(-10), '--o': '0.8s' } as CSSProperties}>
                      <span className="hm-hs2__avatar hm-hs2__avatar--b">J</span>
                      <span>
                        <b>Jordan booked instantly</b> · Dec 10 – 12
                      </span>
                      <b className="hm-hs2__plus">+$116</b>
                    </div>
                  </div>
                </div>

                {/* Scene 3: payouts */}
                <div className="hm-scene hm-sc-3 hm-hscene" style={delay(-5)}>
                  <div className="hm-hs3">
                    <div className="hm-hs3__tile hm-hs3__tile--a" style={{ ...delay(-5), '--o': '0.1s' } as CSSProperties}>
                      <span>ON THE WAY</span>
                      <b>$347.00</b>
                      <span>Arrives tomorrow · TD ····4567</span>
                    </div>
                    <div className="hm-hs3__tile" style={{ ...delay(-5), '--o': '0.3s' } as CSSProperties}>
                      <span>PAID OUT IN 2026</span>
                      <b>$4,318</b>
                      <span>Across 31 trips</span>
                    </div>
                    <div className="hm-hs3__chart">
                      <span>Earnings after fees</span>
                      <div className="hm-hs3__bars">
                        {MONTHS.map(([m, h], i) => (
                          <div key={m}>
                            <span
                              className={i === MONTHS.length - 1 ? 'is-now' : undefined}
                              style={{ ...delay(-5), '--o': `${i * 0.12}s`, height: h } as CSSProperties}
                            />
                            <span>{m}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="hm-split__copy">
          <span className="hm-eyebrow">For hosts</span>
          <h2 className="hm-h2" id="hm-hosts-h">
            Let your ride <span className="hm-hl">work for you</span>
          </h2>
          <Steps
            steps={[
              {
                title: 'List your ride',
                body: 'Free to list, in about 15 minutes. Scan the VIN, add 6 guided photos and let smart pricing set a price below the rental agencies.',
              },
              {
                title: 'Choose who books',
                body: 'Instant book or approve each request. Every guest is verified, and every trip has a signed agreement and photos.',
              },
              {
                title: 'Relax and earn',
                body: 'Keep 75% of the trip price and 100% of extras. Paid to your bank the day after each trip. Hosts earn up to $600 a month.',
              },
            ]}
          />
          <div className="hm-actions">
            <button type="button" className="hm-btn hm-btn--primary" onClick={onList}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 16V11l2-5h10l2 5v5M3 16h18M7 19v-3M17 19v-3" />
                <circle cx="7.5" cy="13" r="1" />
                <circle cx="16.5" cy="13" r="1" />
              </svg>
              List your ride
            </button>
            <button type="button" className="hm-btn hm-btn--fill" onClick={onList}>
              Earnings calculator
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
