import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import PageMeta, { breadcrumbLd, SITE_ORIGIN } from '../components/PageMeta';
import { Button, CheckIcon, PageShell } from '../components/ui';
import { suggestSmartPrice } from '../api/smartPrice';
import { trackEvent } from '../utils/analytics';
import {
  DEFAULT_SERVICE_FEE_RATE,
  resolveServiceFeeRate,
  serviceFeePercentLabel,
} from '../utils/serviceFeeRateLabel';

const CITIES = ['Winnipeg', 'Brandon', 'Regina', 'Saskatoon'] as const;
const TYPES = [
  { id: 'SUV', label: 'SUV', phrase: 'an SUV' },
  { id: 'SEDAN', label: 'Sedan', phrase: 'a sedan' },
  { id: 'TRUCK', label: 'Truck', phrase: 'a truck' },
  { id: 'VAN', label: 'Van', phrase: 'a van' },
] as const;

/** App seed before a VIN is known (`SUGGESTED_DAILY` / HostPriceScreen). */
const FALLBACK_DAILY = 59;

export default function HostLandingPage() {
  const { isAuthenticated, user } = useAuth();
  const [days, setDays] = useState(12);
  const [city, setCity] = useState<(typeof CITIES)[number]>('Winnipeg');
  const [vehicleType, setVehicleType] = useState<(typeof TYPES)[number]['id']>('SUV');
  const [daily, setDaily] = useState(FALLBACK_DAILY);
  const [usedFallback, setUsedFallback] = useState(false);
  const [pulse, setPulse] = useState(false);

  const typeMeta = TYPES.find((t) => t.id === vehicleType) ?? TYPES[0];
  // Public copy stays 25%; signed-in hosts with a custom rate see theirs on the estimate.
  const hostFeeRate = isAuthenticated
    ? resolveServiceFeeRate(user?.hostServiceFeeRate)
    : DEFAULT_SERVICE_FEE_RATE;
  const feeCopy = serviceFeePercentLabel(hostFeeRate);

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

  const amount = Math.round(days * daily * (1 - hostFeeRate));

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
      <div className="mkt mkt--banded mkt--host">
        <header className="mkt__intro mkt__intro--host">
          <div className="mkt-host-hero">
            <div>
              <p className="mkt__eyebrow">For hosts</p>
              <h1 className="mkt__title">
                Let your ride <span className="mkt-mark">work for you</span>.
              </h1>
              <p className="mkt__lead">
                List your ride in about 15 minutes. You set the price, the hours and who books. We handle
                verification, payments and support.
              </p>
              <div className="mkt__chips">
                <span className="mkt__chip"><CheckIcon size={14} /> Every guest verified</span>
                <span className="mkt__chip"><CheckIcon size={14} /> Paid the day after each trip</span>
                <span className="mkt__chip"><CheckIcon size={14} /> Signed agreement on every trip</span>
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
            </div>

            <section className="mkt-card mkt-earn" id="earnings" aria-labelledby="earn-title">
              <h2 id="earn-title">Earnings calculator</h2>
              <p>
                Hosts in {city} with {typeMeta.phrase} like yours earn about
              </p>
              <div className={`mkt-earn__amount${pulse ? ' is-pulse' : ''}`} aria-live="polite">
                ${amount.toLocaleString('en-CA')}
              </div>
              <p>a month</p>

              <div className="mkt-slider">
                <div className="mkt-slider__top">
                  <span id="days-label">Days booked a month</span>
                  <output aria-live="polite">{days}</output>
                </div>
                <input
                  type="range"
                  min={1}
                  max={30}
                  step={1}
                  value={days}
                  aria-labelledby="days-label"
                  onChange={(e) => setDays(Number(e.target.value))}
                />
              </div>

              <div className="mkt-earn__row">
                <label className="mkt-field">
                  <span>Your ride</span>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as (typeof TYPES)[number]['id'])}
                  >
                    {TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="mkt-field">
                  <span>City</span>
                  <select
                    value={city}
                    onChange={(e) => setCity(e.target.value as (typeof CITIES)[number])}
                  >
                    {CITIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <p>
                Based on {usedFallback ? `a $${FALLBACK_DAILY} fallback daily price` : 'smart pricing'}{' '}
                for {typeMeta.phrase} in {city}, after the {feeCopy} service fee. Extras and delivery
                are paid to you in full on top.
              </p>
              <div className="mkt__actions">
                <Button
                  href="/list-your-ride"
                  onClick={() => trackEvent('cta_click', { page: 'host', cta: 'list_ride_calc' })}
                >
                  List your ride
                </Button>
              </div>
            </section>
          </div>
        </header>

        <div className="mkt-grid-3">
          <article className="mkt-card mkt-value-card">
            <span className="mkt-step-card__n" aria-hidden="true">01</span>
            <h3>List it in about 15 minutes</h3>
            <p>Scan the VIN, take 6 photos, set your price and hours.</p>
          </article>
          <article className="mkt-card mkt-value-card">
            <span className="mkt-step-card__n" aria-hidden="true">02</span>
            <h3>You choose who books</h3>
            <p>Instant book, or approve each request. Every guest is verified.</p>
          </article>
          <article className="mkt-card mkt-value-card">
            <span className="mkt-step-card__n" aria-hidden="true">03</span>
            <h3>Get paid after each trip</h3>
            <p>Straight to your bank, the day after the trip ends.</p>
          </article>
        </div>

        <section className="mkt-card">
          <h2>Protected on every trip</h2>
          <p>
            The guest signs the rental agreement at check-in. You agree to it when you accept the
            request (or by turning on instant book).
          </p>
          <p>
            Guests are verified, every trip has check-in photos, and you can charge for fuel,
            kilometres, cleaning and late returns. Late-return charges are pre-filled for you on the
            return check. You decide whether to send them.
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
