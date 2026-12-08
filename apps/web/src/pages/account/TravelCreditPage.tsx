import { useEffect, useMemo, useState } from 'react';
import { getReferralsSummary, type ReferralSummary } from '../../api/referrals';
import AccountShell from '../../components/account/AccountShell';
import { formatMoney, formatShortDate, formatSignedMoney, moneyAmount } from '../../components/account/format';
import { getUseTravelCredit, setUseTravelCredit } from '../../utils/travelCreditPref';
import { Button, Card, ListGroup, ListRow, Toggle } from '../../components/ui';

const REASONS = {
  signup: 'referral_signup',
  trip: 'referral_friend_trip_completed',
  used: 'checkout_applied',
  refund: 'checkout_refund',
} as const;

function ledgerCopy(
  row: NonNullable<ReferralSummary['ledger']>[number],
  names: Record<string, string>,
): { title: string; meta: string } {
  const date = formatShortDate(row.createdAt);
  if (row.reason === REASONS.trip) {
    const name = (row.friendUserId && names[row.friendUserId]) || 'Friend';
    return { title: `${name}’s first trip`, meta: `${date} · invite`.replace(/^ · /, '') };
  }
  if (row.reason === REASONS.used) return { title: 'Used on a trip', meta: `${date} · used`.replace(/^ · /, '') };
  if (row.reason === REASONS.signup) return { title: 'Welcome credit', meta: `${date} · invite`.replace(/^ · /, '') };
  if (row.reason === REASONS.refund) return { title: 'Credit returned', meta: `${date} · refund`.replace(/^ · /, '') };
  return { title: 'Travel credit', meta: date };
}

function CreditBody() {
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [useCredit, setUse] = useState(getUseTravelCredit);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getReferralsSummary()
      .then((row) => {
        if (!cancelled) setSummary(row);
      })
      .catch(() => {
        if (!cancelled) setMissing(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const names = useMemo(() => {
    const map: Record<string, string> = {};
    (summary?.invites || []).forEach((inv) => {
      if (inv.userId) map[inv.userId] = inv.name;
    });
    return map;
  }, [summary]);

  const balance = moneyAmount(summary?.creditsBalance);

  return (
    <div className="acct-page">
      <h1 className="acct-title">Travel credit</h1>
      {missing ? <p className="acct-muted">We couldn’t load your credit. Try again in a moment.</p> : null}
      <div className="acct-balance">
        <span>Available</span>
        <b>{formatMoney(balance)}</b>
        <span>Comes off your next trip automatically</span>
      </div>
      <Card>
        <div className="acct-switchrow">
          <span>
            <b>Use credit at checkout</b>
            <span className="acct-muted">Turn off to save it for later</span>
          </span>
          <Toggle
            checked={useCredit}
            label="Use credit at checkout"
            onChange={(next) => {
              setUse(next);
              setUseTravelCredit(next);
            }}
          />
        </div>
      </Card>
      <section>
        <h2 className="acct-section">History</h2>
        {(summary?.ledger || []).length === 0 ? (
          <p className="acct-muted">Credit you earn from invites will show up here.</p>
        ) : (
          <ListGroup>
            {summary?.ledger?.map((row) => {
              const line = ledgerCopy(row, names);
              return <ListRow key={row.id} title={line.title} sub={line.meta} right={<b>{formatSignedMoney(row.amount)}</b>} />;
            })}
          </ListGroup>
        )}
      </section>
      <p className="acct-note">
        Credit pays for the trip price, not the trip fee or after-trip charges. It can’t be cashed out, and it doesn’t expire while your account is open. If a trip is cancelled, the credit you used comes back.
      </p>
      <ListGroup>
        <ListRow title="Invite friends" sub="Give $25, get $25" href="/profile/invite" chevron />
      </ListGroup>
      <Button href="/profile/invite">Invite friends</Button>
    </div>
  );
}

export default function TravelCreditPage() {
  return (
    <AccountShell title="Travel credit">
      <CreditBody />
    </AccountShell>
  );
}
