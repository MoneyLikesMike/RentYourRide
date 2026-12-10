import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../api/http';
import { listHostListings } from '../../api/hostListings';
import {
  isPayoutAccountReady,
  payoutsAccountStatus,
  payoutsSummary,
  summaryHasPayoutActivity,
  type PayoutsSummary,
} from '../../api/payouts';
import GetPaidGate from '../../components/GetPaidGate';
import HostingShell from '../../components/hosting/HostingShell';
import {
  Button,
  ListGroup,
  ListRow,
  Note,
  Pill,
  Skeleton,
} from '../../components/ui';
import { formatCadMoney } from '../../utils/formatMoney';
import { isHostListingRemoved } from '../../utils/listingStatus';

function payoutStatusPill(status: string): { label: string; tone: 'mint' | 'yellow' | 'grey' | 'red' } {
  const s = String(status || '').toLowerCase();
  if (s === 'paid') return { label: 'In your bank', tone: 'mint' };
  if (s === 'failed' || s === 'canceled' || s === 'cancelled') {
    return { label: 'Returned', tone: 'red' };
  }
  if (s === 'balance') {
    return { label: 'In your balance', tone: 'yellow' };
  }
  if (s === 'in_transit' || s === 'pending' || s === 'in_transit_to_bank') {
    return { label: 'On the way', tone: 'yellow' };
  }
  return { label: 'On the way', tone: 'yellow' };
}

function formatPayoutDay(payout: {
  arrivalDate?: string | null;
  created?: number | string;
  date?: string;
}): string {
  const raw = payout.date || payout.arrivalDate || payout.created;
  if (raw == null) return 'Payout';
  const ms =
    typeof raw === 'number'
      ? raw > 1e12
        ? raw
        : raw * 1000
      : new Date(raw).getTime();
  if (!Number.isFinite(ms)) return 'Payout';
  return new Date(ms).toLocaleDateString('en-CA', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function payoutSub(payout: {
  id: string;
  guests?: string[];
  tripCount?: number;
  label?: string;
  bankLast4?: string | null;
}): string {
  if (String(payout.id).startsWith('week-')) {
    return payout.label || 'Weekly trip payment';
  }
  const guests = (payout.guests || []).filter(Boolean);
  const count = Number(payout.tripCount) || guests.length;
  if (guests.length) {
    return `${guests.join(', ')} · ${count} trip${count === 1 ? '' : 's'}`;
  }
  if (payout.label && !/^po_|acct_|week-|bal_/i.test(payout.label) && payout.label !== payout.id) {
    return payout.label;
  }
  if (payout.bankLast4) return `Ending ${payout.bankLast4}`;
  return 'Payout';
}

/** Bank payouts only — hide week-* / internal balance transfer rows. */
function visiblePayouts(summary: PayoutsSummary | null) {
  const rows = (summary?.payouts || []).filter((row) => {
    const id = String(row.id || '');
    if (id.startsWith('week-')) return false;
    if (String(row.status || '').toLowerCase() === 'balance') return false;
    return true;
  });
  const pending = Number(summary?.pendingAmount) || 0;
  const hasOnTheWay = rows.some((row) => {
    const s = String(row.status || '').toLowerCase();
    return s === 'pending' || s === 'in_transit' || s === 'in_transit_to_bank';
  });
  // Money already leaving Stripe shows on the summary card — mirror it in Recent
  // when Stripe hasn't listed an in-transit payout object yet.
  if (pending > 0 && !hasOnTheWay) {
    // Prefer guest names from week/balance rows that mirror the pending balance.
    const guestPool = [
      ...new Set(
        (summary?.payouts || [])
          .flatMap((row) => row.guests || [])
          .map((name) => String(name || '').trim())
          .filter(Boolean),
      ),
    ];
    const tripCount = guestPool.length || Number(summary?.pendingTrips) || 0;
    rows.unshift({
      id: 'on-the-way',
      amount: pending,
      status: 'in_transit',
      guests: guestPool,
      tripCount,
      label: guestPool.length
        ? `${guestPool.join(', ')} · ${tripCount || guestPool.length} trip${
            (tripCount || guestPool.length) === 1 ? '' : 's'
          }`
        : 'On the way to your bank',
      date: new Date().toISOString(),
    });
  }
  return rows.slice(0, 6);
}

function Body() {
  const [params] = useSearchParams();
  const forceEmpty = params.get('empty') === '1';
  const [loading, setLoading] = useState(true);
  const [showEmpty, setShowEmpty] = useState(forceEmpty);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [summary, setSummary] = useState<PayoutsSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [listingsRaw, status, s] = await Promise.all([
        listHostListings(),
        payoutsAccountStatus().catch(() => null),
        payoutsSummary().catch(() => null),
      ]);
      const listings = listingsRaw.filter((listing) => !isHostListingRemoved(listing));
      const stripeReady = isPayoutAccountReady(status);
      if (!stripeReady) {
        try {
          sessionStorage.removeItem('ryr_payout_setup_complete');
        } catch {
          /* ignore */
        }
      }
      let local = false;
      try {
        local = sessionStorage.getItem('ryr_payout_setup_complete') === '1';
      } catch {
        local = false;
      }
      const hasConnect = !!status?.hasAccount || !!s?.hasAccount;
      const hasHistory = summaryHasPayoutActivity(s);
      // Hub whenever Connect exists, payout history/balance exists, or a ride is listed.
      // "List a ride first" only when there is no account and no payout history.
      const hasHub =
        listings.length > 0 || stripeReady || local || hasConnect || hasHistory;
      if (forceEmpty || !hasHub) {
        setShowEmpty(true);
        setNeedsOnboarding(false);
        setSummary(null);
        return;
      }
      setShowEmpty(false);
      if (!hasConnect && !hasHistory && !stripeReady && !local) {
        setNeedsOnboarding(true);
        setSummary(null);
        return;
      }
      setNeedsOnboarding(false);
      setSummary(s);
      const months = s?.months || [];
      const current =
        months.find((m) => (m as { current?: boolean }).current) ||
        months[months.length - 1];
      setSelectedMonth(current?.key || months[0]?.key || null);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not load payouts',
      );
    } finally {
      setLoading(false);
    }
  }, [forceEmpty]);

  useEffect(() => {
    void load();
  }, [load]);

  const months = summary?.months || [];
  const maxMonth = useMemo(
    () => Math.max(1, ...months.map((m) => Number(m.amount) || 0)),
    [months],
  );
  const activeMonth =
    months.find((m) => m.key === selectedMonth) || months[months.length - 1] || null;

  const onTheWay = Number(summary?.pendingAmount) || 0;
  const waitingAmount = Number.isFinite(Number(summary?.waitingAmount))
    ? Number(summary?.waitingAmount)
    : Number(summary?.availableAmount) || 0;
  const paidYear = Number(summary?.paidThisYear) || 0;
  const bank = summary?.bank;
  const bankBit = bank?.last4
    ? `${bank.bankName || bank.name || 'Bank'} ending ${bank.last4}`
    : 'Your bank';
  const failed = summary?.failed;
  const setupNeeded = Array.isArray(summary?.setupRows)
    ? summary!.setupRows!.some((row) => row.done === false)
    : !!summary?.requirementsDue;
  const recent = visiblePayouts(summary);

  if (loading) {
    return (
      <div className="acct-page host-payouts" aria-busy="true">
        <Skeleton height={40} width="30%" />
        <Skeleton height={120} />
        <Skeleton height={220} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="acct-page host-payouts">
        <Note tone="error" title="Couldn’t load payouts">
          <p>{error}</p>
          <Button onClick={() => void load()}>Try again</Button>
        </Note>
      </div>
    );
  }

  if (showEmpty) {
    return (
      <div className="acct-page host-payouts">
        <h1 className="acct-title">Payouts</h1>
        <p className="acct-muted">List a ride first — then we can send your earnings.</p>
        <Button href="/host">List your first ride</Button>
      </div>
    );
  }

  if (needsOnboarding) {
    return (
      <div className="acct-page host-payouts">
        <h1 className="acct-title">Payouts</h1>
        <GetPaidGate returnPath="/hosting/payouts" />
      </div>
    );
  }

  return (
    <div className="acct-page host-payouts">
      <div className="host-payouts__head">
        <h1 className="acct-title">Payouts</h1>
        <Button variant="secondary" href="/hosting/payouts/settings">
          Payout settings
        </Button>
      </div>

      {failed ? (
        <Link to="/hosting/payouts/bank" className="host-payouts__banner host-payouts__banner--error">
          {failed.message || 'Your bank sent a payout back'} · Update bank account
        </Link>
      ) : null}

      {setupNeeded ? (
        <Link to="/hosting/payouts/setup" className="host-payouts__banner">
          Finish payout setup · Stripe needs one more thing
          {waitingAmount > 0 ? ` before it can send ${formatCadMoney(waitingAmount)}` : ''}.
        </Link>
      ) : null}

      <div className="host-payouts__cards">
        <div className="host-payouts__card host-payouts__card--mint">
          <span className="host-payouts__eyebrow">On the way to your bank</span>
          <b className="host-payouts__amount">{formatCadMoney(onTheWay)}</b>
          <span className="acct-muted">{bankBit}</span>
        </div>
        <div className="host-payouts__card">
          <span className="host-payouts__eyebrow">Next payout</span>
          <b className="host-payouts__amount">{formatCadMoney(waitingAmount)}</b>
          <span className="acct-muted">Waiting in Stripe</span>
        </div>
        <div className="host-payouts__card">
          <span className="host-payouts__eyebrow">Paid out in {new Date().getFullYear()}</span>
          <b className="host-payouts__amount">{formatCadMoney(paidYear)}</b>
          <span className="acct-muted">After fees</span>
        </div>
      </div>

      <div className="host-payouts__earnings">
        <div className="host-payouts__earnings-head">
          <div>
            <h2 className="host-payouts__section-title">Earnings</h2>
            <p className="acct-muted">After fees · each month counts the trips that ended in it</p>
          </div>
          {activeMonth ? (
            <div className="host-payouts__month-focus">
              <b>{activeMonth.label}</b>
              <b className="host-payouts__amount host-payouts__amount--sm">
                {formatCadMoney(Number(activeMonth.amount) || 0)}
              </b>
            </div>
          ) : null}
        </div>
        {months.length ? (
          <div className="host-payouts__bars" role="list">
            {months.map((month) => {
              const amount = Number(month.amount) || 0;
              const height = Math.max(8, Math.round((amount / maxMonth) * 150));
              const active = month.key === (activeMonth?.key || selectedMonth);
              return (
                <button
                  key={month.key}
                  type="button"
                  role="listitem"
                  className={`host-payouts__bar${active ? ' is-active' : ''}`}
                  onClick={() => setSelectedMonth(month.key)}
                >
                  <span className="host-payouts__bar-value">${Math.round(amount).toLocaleString('en-CA')}</span>
                  <span className="host-payouts__bar-fill" style={{ height }} />
                  <span className="host-payouts__bar-label">{month.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="acct-muted">Your first payout is next.</p>
        )}
      </div>

      <div className="host-payouts__recent">
        <div className="host-payouts__earnings-head">
          <h2 className="host-payouts__section-title">Recent payouts</h2>
        </div>
        {recent.length ? (
          <ListGroup>
            {recent.map((payout) => {
              const pill = payoutStatusPill(payout.status);
              const synthetic = payout.id === 'on-the-way';
              return (
                <ListRow
                  key={payout.id}
                  title={formatPayoutDay(payout)}
                  sub={payoutSub(payout)}
                  href={synthetic ? undefined : `/hosting/payouts/${encodeURIComponent(payout.id)}`}
                  chevron={!synthetic}
                  right={
                    <span className="host-payouts__row-right">
                      <b>{formatCadMoney(Number(payout.amount) || 0)}</b>
                      <Pill tone={pill.tone}>{pill.label}</Pill>
                    </span>
                  }
                />
              );
            })}
          </ListGroup>
        ) : (
          <p className="acct-muted">Your first payout is next.</p>
        )}
      </div>

      <p className="acct-muted host-payouts__footnote">
        We send your earnings the day after each trip ends. Your bank usually shows them 2 business days later.
      </p>
    </div>
  );
}

export default function HostingPayoutsPage() {
  return (
    <HostingShell title="Payouts">
      <Body />
    </HostingShell>
  );
}
