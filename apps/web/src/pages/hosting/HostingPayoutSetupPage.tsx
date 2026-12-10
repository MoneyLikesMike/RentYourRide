import { useCallback, useEffect, useState } from 'react';
import {
  connectOnboardingLink,
  payoutRequirements,
  payoutsSummary,
  type PayoutRequirements,
} from '../../api/payouts';
import GetPaidGate from '../../components/GetPaidGate';
import HostingShell from '../../components/hosting/HostingShell';
import { Button, ListGroup, ListRow, Note, Pill, Skeleton } from '../../components/ui';

function money(amount: number): string {
  return amount.toLocaleString('en-CA', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function Body() {
  const [needs, setNeeds] = useState<PayoutRequirements | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [useForm, setUseForm] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rows, summary] = await Promise.all([
        payoutRequirements(),
        payoutsSummary().catch(() => null),
      ]);
      setNeeds(rows);
      setWaiting(
        Number(summary?.waitingAmount) ||
          Number(summary?.pendingAmount) ||
          Number(rows.pendingAmount) ||
          0,
      );
      if (!rows.express && !rows.bankLast4 && !rows.payoutsEnabled && !rows.rows.length) {
        setUseForm(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load payout requirements');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openStripe = async () => {
    setBusy(true);
    setError(null);
    try {
      if (needs?.updateUrl) {
        window.location.assign(needs.updateUrl);
        return;
      }
      const origin = window.location.origin;
      const { url } = await connectOnboardingLink({
        returnUrl: `${origin}/hosting/payouts/setup?payout=return`,
        refreshUrl: `${origin}/hosting/payouts/setup?payout=refresh`,
      });
      window.location.assign(url);
    } catch (err) {
      const code =
        err && typeof err === 'object' && 'body' in err
          ? (err as { body?: { code?: string } }).body?.code
          : null;
      if (code === 'USE_PAYOUT_SETUP_FORM') {
        setUseForm(true);
        setBusy(false);
        return;
      }
      setError(err instanceof Error ? err.message : 'Could not open Stripe');
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="acct-page" aria-busy="true">
        <Skeleton height={36} width="50%" />
        <Skeleton height={160} />
      </div>
    );
  }

  if (useForm) {
    return (
      <div className="acct-page">
        <h1 className="acct-title">Get paid</h1>
        <GetPaidGate returnPath="/hosting/payouts" />
      </div>
    );
  }

  const rows = needs?.rows || [];
  const doneCount = rows.filter((row) => row.status === 'done').length;

  return (
    <div className="acct-page">
      <h1 className="acct-title">Stripe needs one more thing</h1>
      <p className="acct-muted">
        To keep sending your payouts, Stripe needs to confirm your identity. It takes about 2 minutes.
      </p>

      {waiting > 0 ? (
        <div className="host-payouts__card host-payouts__card--mint" style={{ marginTop: 16 }}>
          <span className="host-payouts__eyebrow">Waiting for you, held safely</span>
          <b className="host-payouts__amount">${money(waiting)}</b>
        </div>
      ) : null}

      {error ? (
        <Note tone="error" title="Couldn’t continue">
          <p>{error}</p>
        </Note>
      ) : null}

      <div style={{ marginTop: 20 }}>
        <div className="host-payouts__earnings-head">
          <h2 className="host-payouts__section-title">Finish payout setup</h2>
          {rows.length ? (
            <span className="acct-muted">
              {doneCount} of {rows.length} done
            </span>
          ) : null}
        </div>
        {rows.length ? (
          <ListGroup>
            {rows.map((row) => (
              <ListRow
                key={row.key}
                title={row.label}
                sub={row.detail}
                right={
                  <Pill tone={row.status === 'done' ? 'mint' : 'yellow'}>
                    {row.status === 'done' ? 'Done' : 'Needed'}
                  </Pill>
                }
              />
            ))}
          </ListGroup>
        ) : (
          <p className="acct-muted">You’re all set — or Stripe will ask for the next document when you continue.</p>
        )}
      </div>

      <div className="acct-actions" style={{ marginTop: 20 }}>
        <Button loading={busy} onClick={() => void openStripe()}>
          Continue with Stripe
        </Button>
        <Button variant="secondary" href="/hosting/payouts">
          Back to payouts
        </Button>
      </div>
    </div>
  );
}

export default function HostingPayoutSetupPage() {
  return (
    <HostingShell title="Payout setup">
      <Body />
    </HostingShell>
  );
}
