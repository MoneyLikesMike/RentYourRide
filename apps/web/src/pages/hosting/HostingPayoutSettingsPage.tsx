import { useCallback, useEffect, useState } from 'react';
import {
  payoutsSummary,
  setPayoutSchedule,
  type PayoutsSummary,
} from '../../api/payouts';
import HostingShell from '../../components/hosting/HostingShell';
import { Button, ListGroup, ListRow, Note, Skeleton, Toggle } from '../../components/ui';

function Body() {
  const [summary, setSummary] = useState<PayoutsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await payoutsSummary());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load settings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const schedule =
    typeof summary?.schedule === 'string'
      ? summary.schedule
      : summary?.schedule?.interval || 'daily';
  const weekly = schedule === 'weekly';

  const setWeekly = async (on: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await setPayoutSchedule(on ? 'weekly' : 'daily');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update schedule');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="acct-page" aria-busy="true">
        <Skeleton height={36} width="40%" />
        <Skeleton height={180} />
      </div>
    );
  }

  const bank = summary?.bank;
  const bankSub = bank?.last4
    ? `${bank.bankName || bank.name || 'Bank'} ending ${bank.last4}`
    : 'Add a bank account';

  return (
    <div className="acct-page">
      <h1 className="acct-title">Payout settings</h1>
      <p className="acct-muted">Bank, when we pay you, tax number, and statements.</p>

      {error ? (
        <Note tone="error" title="Couldn’t update">
          <p>{error}</p>
        </Note>
      ) : null}

      <ListGroup>
        <ListRow
          title="Bank account"
          sub={bankSub}
          href="/hosting/payouts/bank"
          chevron
        />
        <ListRow
          title="When we pay you"
          sub={weekly ? 'Weekly on Mondays' : 'The day after each trip'}
          right={
            <Toggle
              checked={weekly}
              disabled={busy}
              label="Weekly payouts"
              onChange={(checked) => void setWeekly(checked)}
            />
          }
        />
        <ListRow title="Tax number" sub="Needed by Jan 31" href="/hosting/payouts/tax" chevron />
        <ListRow
          title="Your details"
          sub="Update name, address, or ID with Stripe"
          href="/hosting/payouts/setup"
          chevron
        />
      </ListGroup>

      <div className="acct-actions">
        <Button variant="secondary" href="/hosting/payouts">
          Back to payouts
        </Button>
      </div>
    </div>
  );
}

export default function HostingPayoutSettingsPage() {
  return (
    <HostingShell title="Payout settings">
      <Body />
    </HostingShell>
  );
}
