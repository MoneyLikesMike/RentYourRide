import { useEffect, useState } from 'react';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, Chip, PageShell } from '../components/ui';
import { suggestSmartPrice } from '../api/smartPrice';
import { trackEvent } from '../utils/analytics';

const CITIES = ['Winnipeg', 'Brandon', 'Regina', 'Saskatoon'] as const;
const TYPES = [
  { id: 'SUV', label: 'SUV', article: 'an', phrase: 'an SUV' },
  { id: 'SEDAN', label: 'Sedan', article: 'a', phrase: 'a Sedan' },
  { id: 'TRUCK', label: 'Truck', article: 'a', phrase: 'a Truck' },
  { id: 'VAN', label: 'Van', article: 'a', phrase: 'a Van' },
] as const;

/** App seed before a VIN is known (`SUGGESTED_DAILY` / HostPriceScreen). */
const FALLBACK_DAILY = 59;

export default function HostLandingPage() {
  const [days, setDays] = useState(12);
  const [city, setCity] = useState<(typeof CITIES)[number]>('Winnipeg');
  const [vehicleType, setVehicleType] = useState<(typeof TYPES)[number]['id']>('SUV');
  const [daily, setDaily] = useState(FALLBACK_DAILY);
  const [usedFallback, setUsedFallback] = useState(false);
  const [pulse, setPulse] = useState(false);

  const typeMeta = TYPES.find((t) => t.id === vehicleType) ?? TYPES[0];

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // No year filter — year±3 dropped every comparable on bedev and pinned $40/$59.
        const res = await suggestSmartPrice({
          city,
          vehicleType,
          price: FALLBACK_DAILY,
        });
        const next = Number(res.suggestedDaily ?? res.rateBase);
        if (!cancelled && Number.isFinite(next) && next > 0) {
          setDaily(next);
          setUsedFallback(false);
          return;
        }
      } catch {
        /* fall through */
      }
      if (!cancelled) {
        setDaily(FALLBACK_DAILY);
        setUsedFallback(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [city, vehicleType]);

  const amount = Math.round(days * daily * 0.75);

  useEffect(() => {
    setPulse(true);
    const t = window.setTimeout(() => setPulse(false), 280);
    trackEvent('earnings_calculator_change', { days, city, type: vehicleType });
    return () => window.clearTimeout(t);
  }, [amount, days, city, vehicleType]);

  return (
    <PageShell>
      <PageMeta
        title="Host your ride | Earn with Rent Your Ride"
        description="List your car in about 15 minutes. Verified guests, payouts the day after each trip, and smart pricing below the rental counters."
        canonical={`${SITE_ORIGIN}/host`}
        jsonLd={breadcrumbLd([{ name: 'Host your ride', path: '/host' }])}
      />
      <div className="mkt">
        <header className="mkt__hero">
          <p className="mkt__eyebrow">For hosts</p>
          <h1 className="mkt__title">
            Let your ride <span className="mkt-mark">work for you</span>.
          </h1>
          <p className="mkt__lead">
            List your ride in about 15 minutes. You set the price, the hours and who books. We handle
            verification, payments and support.
          </p>
          <div className="mkt__chips">
            <span className="mkt__chip">Every guest verified</span>
            <span className="mkt__chip">Paid the day after each trip</span>
            <span className="mkt__chip">Signed agreement on every trip</span>
          </div>
          <div className="mkt__actions">
            <Button
              href="/list-your-ride"
              onClick={() => trackEvent('cta_click', { page: 'host', cta: 'list_ride' })}
            >
              List your ride
            </Button>
            <Button variant="secondary" href="/how-it-works">
              How hosting works
            </Button>
          </div>
        </header>

        <section className="mkt-card mkt-earn" id="earnings" aria-labelledby="earn-title">
          <h2 id="earn-title">Earnings calculator</h2>
          <p>
            Hosts in {city} with {typeMeta.phrase} like yours earn about
          </p>
          <div className={`mkt-earn__amount${pulse ? ' is-pulse' : ''}`} aria-live="polite">
            ${amount.toLocaleString('en-CA')}
          </div>
          <p>a month</p>

          <div className="mkt-earn__row">
            <span className="mkt-earn__label" id="days-label">
              Days booked a month
            </span>
            <div className="mkt-stepper" role="group" aria-labelledby="days-label">
              <button
                type="button"
                aria-label="Fewer days"
                onClick={() => setDays((d) => Math.max(1, d - 1))}
              >
                −
              </button>
              <output aria-live="polite">{days}</output>
              <button
                type="button"
                aria-label="More days"
                onClick={() => setDays((d) => Math.min(30, d + 1))}
              >
                +
              </button>
            </div>
          </div>

          <div className="mkt-earn__row">
            <span className="mkt-earn__label">City</span>
            <div className="mkt__chips">
              {CITIES.map((c) => (
                <Chip key={c} selected={c === city} onClick={() => setCity(c)}>
                  {c}
                </Chip>
              ))}
            </div>
          </div>

          <div className="mkt-earn__row">
            <span className="mkt-earn__label">Vehicle type</span>
            <div className="mkt__chips">
              {TYPES.map((t) => (
                <Chip
                  key={t.id}
                  selected={t.id === vehicleType}
                  onClick={() => setVehicleType(t.id)}
                >
                  {t.label}
                </Chip>
              ))}
            </div>
          </div>

          <p>
            Based on {usedFallback ? `a $${FALLBACK_DAILY} fallback daily price` : 'smart pricing'}{' '}
            for {typeMeta.phrase} in {city}, after the 25% Rent Your Ride fee. Extras and delivery
            are paid to you in full on top.
          </p>
        </section>

        <ol className="mkt-steps">
          <li>
            <span className="mkt-steps__n">1</span>
            <div className="mkt-steps__body">
              <b>List it in about 15 minutes</b>
              <span>Scan the VIN, take 6 photos, set your price and hours.</span>
            </div>
          </li>
          <li>
            <span className="mkt-steps__n">2</span>
            <div className="mkt-steps__body">
              <b>You choose who books</b>
              <span>Instant book, or approve each request. Every guest is verified.</span>
            </div>
          </li>
          <li>
            <span className="mkt-steps__n">3</span>
            <div className="mkt-steps__body">
              <b>Get paid after each trip</b>
              <span>Straight to your bank, the day after the trip ends.</span>
            </div>
          </li>
        </ol>

        <section className="mkt-card">
          <h2>Protected on every trip</h2>
          <p>
            The guest signs the rental agreement at check-in. You agree to it when you accept the
            request (or by turning on instant book).
          </p>
          <p>
            Guests are verified, every trip has check-in photos, and you can charge for fuel,
            kilometres, cleaning and late returns.
          </p>
        </section>

        <section className="mkt-band">
          <h2>Ready to earn?</h2>
          <p className="mkt__lead" style={{ color: 'inherit' }}>
            Most hosts are live the same day.
          </p>
          <div className="mkt__actions">
            <Button
              href="/list-your-ride"
              onClick={() => trackEvent('cta_click', { page: 'host', cta: 'list_ride' })}
            >
              List your ride
            </Button>
          </div>
        </section>
      </div>
    </PageShell>
  );
}
