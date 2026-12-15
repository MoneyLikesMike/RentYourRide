import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { payoutDetail, payoutRequirements } from '../../api/payouts';
import HostingShell from '../../components/hosting/HostingShell';
import { Button, Note, Pill, Skeleton } from '../../components/ui';
import { formatCadMoney } from '../../utils/formatMoney';
import { serviceFeeOfDailyRateDetail } from '../../utils/serviceFeeRateLabel';

type TripRow = {
  id?: string;
  title?: string;
  guest?: string;
  partLabel?: string | null;
  start?: number | string;
  end?: number | string;
  days?: number;
  daily?: number;
  fee?: number;
  serviceFeeRate?: number | null;
  extras?: number;
  delivery?: number;
  afterTrip?: number;
  breakdown?: boolean;
  earned?: number;
};

type Detail = {
  id: string;
  amount: number;
  status: string;
  failureMessage?: string | null;
  created?: string;
  arrivalDate?: string | null;
  bankName?: string | null;
  bankLast4?: string | null;
  trips?: TripRow[];
  otherAdjustments?: number;
  total?: number;
  endedAt?: number | null;
  sentAt?: number | null;
  arrivedAt?: number | null;
};

function dayLabel(value: number | string | null | undefined): string {
  if (value == null || value === '') return '';
  const ms = typeof value === 'number' ? value : new Date(value).getTime();
  if (!Number.isFinite(ms)) return '';
  return new Date(ms).toLocaleDateString('en-CA', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function endedLabel(trip: TripRow | undefined): string {
  const match = /^Week (\d+)/.exec(String(trip?.partLabel || ''));
  return match ? `Week ${match[1]} ended` : 'Trips ended';
}

function statusPill(
  status: string,
  held: boolean,
): { label: string; tone: 'mint' | 'yellow' | 'red' | 'grey' } {
  const s = String(status || '').toLowerCase();
  if (s === 'paid') return { label: 'In your bank', tone: 'mint' };
  if (s === 'failed' || s === 'canceled' || s === 'cancelled') {
    return { label: 'Returned', tone: 'red' };
  }
  if (held) return { label: 'Held until you finish setup', tone: 'yellow' };
  if (s === 'balance') return { label: 'Sent to your balance', tone: 'yellow' };
  return { label: 'On the way', tone: 'yellow' };
}

function Body() {
  const { payoutId = '' } = useParams<{ payoutId: string }>();
  const [detail, setDetail] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [requirementsDue, setRequirementsDue] = useState(false);

  const load = useCallback(async () => {
    if (!payoutId) return;
    setLoading(true);
    setError(null);
    try {
      const [body, needs] = await Promise.all([
        payoutDetail(payoutId) as Promise<Detail>,
        payoutRequirements().catch(() => null),
      ]);
      setDetail(body);
      const due =
        !needs?.express ||
        !needs?.payoutsEnabled ||
        !!(needs?.rows || []).length ||
        !!needs?.payoutsPaused;
      setRequirementsDue(due);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load payout');
    } finally {
      setLoading(false);
    }
  }, [payoutId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="acct-page" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={200} />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="acct-page">
        <Note tone="error" title="Payout not found">
          <p>{error || 'This payout isn’t available.'}</p>
          <Button href="/hosting/payouts">Back to payouts</Button>
        </Note>
      </div>
    );
  }

  const heldInBalance = detail.status === 'balance' && requirementsDue;
  const pill = statusPill(detail.status, heldInBalance);
  const bank =
    detail.bankLast4
      ? `${detail.bankName || 'Bank'} ending ${detail.bankLast4}`
      : 'Your bank';
  const trips = detail.trips || [];
  const timeline = [
    [endedLabel(trips[0]), detail.endedAt || trips[0]?.end],
    ['Sent by Rent Your Ride', detail.sentAt || detail.created],
    [
      heldInBalance ? 'Held until you finish setup' : pill.label,
      heldInBalance ? detail.sentAt || detail.created : detail.arrivedAt || detail.arrivalDate,
    ],
  ] as const;

  return (
    <div className="acct-page host-payout-detail">
      <Link to="/hosting/payouts" className="acct-back host-manage__back-desktop">
        Payouts
      </Link>
      <div className="host-payout-detail__hero">
        <h1 className="acct-title">{formatCadMoney(Number(detail.amount) || 0)}</h1>
        <Pill tone={pill.tone}>{pill.label}</Pill>
        <p className="acct-muted">{bank}</p>
      </div>

      {detail.failureMessage ? (
        <Note tone="error" title="Payout returned">
          <p>{detail.failureMessage}</p>
          <Button href="/hosting/payouts/bank">Update bank account</Button>
        </Note>
      ) : null}

      <div className="host-payout-detail__timeline">
        {timeline.map(([label, at]) => (
          <div key={String(label)} className="host-payout-detail__line">
            <span>{label}</span>
            <span className="acct-muted">{dayLabel(at)}</span>
          </div>
        ))}
      </div>

      <h2 className="host-payouts__section-title">Trips in this payout</h2>
      {trips.length === 0 ? (
        <p className="acct-muted">
          Trip details appear here once the payout’s transfers include a booking.
        </p>
      ) : (
        <ul className="host-payout-detail__trips">
          {trips.map((trip, index) => {
            const days = Math.max(1, Number(trip.days) || 1);
            const daily = Number(trip.daily) || 0;
            const fee = Number(trip.fee) || 0;
            const extras = Number(trip.extras) || 0;
            const delivery = Number(trip.delivery) || 0;
            const afterTrip = Number(trip.afterTrip) || 0;
            const showBreakdown = trip.breakdown !== false;
            return (
              <li key={trip.id || `${trip.guest}-${index}`} className="host-payout-detail__card">
                <div className="host-payout-detail__card-head">
                  <b>{trip.title || 'Ride'}</b>
                  <span className="acct-muted">
                    {trip.partLabel
                      ? `${trip.guest || 'Guest'} · ${trip.partLabel}`
                      : `${trip.guest || 'Guest'} · ${dayLabel(trip.start)} – ${dayLabel(trip.end)}`}
                  </span>
                </div>
                {showBreakdown ? (
                  <>
                    <div className="host-payout-detail__line">
                      <span>
                        {trip.partLabel === 'Trip extension' ? 'Trip extension · ' : ''}
                        {formatCadMoney(daily)} × {days} day{days === 1 ? '' : 's'}
                      </span>
                      <span>{formatCadMoney(daily * days)}</span>
                    </div>
                    <div className="host-payout-detail__line">
                      <span>Service fee · {serviceFeeOfDailyRateDetail(trip.serviceFeeRate)}</span>
                      <span>{formatCadMoney(-fee)}</span>
                    </div>
                    {delivery > 0 ? (
                      <div className="host-payout-detail__line">
                        <span>Delivery</span>
                        <span>{formatCadMoney(delivery)}</span>
                      </div>
                    ) : null}
                    {extras > 0 ? (
                      <div className="host-payout-detail__line">
                        <span>Extras</span>
                        <span>{formatCadMoney(extras)}</span>
                      </div>
                    ) : null}
                  </>
                ) : null}
                {afterTrip ? (
                  <div className="host-payout-detail__line">
                    <span>After-trip charges</span>
                    <span>{formatCadMoney(afterTrip)}</span>
                  </div>
                ) : null}
                <div className="host-payout-detail__line host-payout-detail__line--strong">
                  <span>You earned</span>
                  <span>{formatCadMoney(Number(trip.earned) || 0)}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {Number(detail.otherAdjustments) ? (
        <div className="host-payout-detail__card">
          <div className="host-payout-detail__line host-payout-detail__line--strong">
            <span>Other adjustments</span>
            <span>{formatCadMoney(Number(detail.otherAdjustments) || 0)}</span>
          </div>
        </div>
      ) : null}

      <div className="host-payout-detail__total">
        <span>Payout total</span>
        <b>{formatCadMoney(Number(detail.total ?? detail.amount) || 0)}</b>
      </div>

      <Link to="/help" className="host-payout-detail__help">
        <b>{heldInBalance ? 'Finish setup to send it to your bank' : "Payout didn't arrive?"}</b>
        <span className="acct-muted">
          {heldInBalance
            ? 'Stripe still needs a few details before this transfer can leave your balance.'
            : 'Most banks show it within 2 business days.'}
        </span>
      </Link>

      {detail.id && !String(detail.id).startsWith('week-') ? (
        <p className="acct-muted host-payout-detail__id">Payout ID {detail.id}</p>
      ) : null}
    </div>
  );
}

export default function HostingPayoutDetailPage() {
  return (
    <HostingShell title="Payout">
      <Body />
    </HostingShell>
  );
}
