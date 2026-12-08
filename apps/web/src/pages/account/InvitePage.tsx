import { useEffect, useState } from 'react';
import { getReferralsSummary, type ReferralSummary } from '../../api/referrals';
import AccountShell, { useAccount } from '../../components/account/AccountShell';
import { formatMoney, formatShortDate, moneyAmount } from '../../components/account/format';
import { usePhone } from '../../components/account/usePhone';
import { trackEvent } from '../../utils/analytics';
import { publicWebUrl } from '../../utils/webOrigin';
import { Button, Dialog, useToast } from '../../components/ui';

const SEEN_KEY = 'ryr_credit_earned_seen';
const EARNED = 'referral_friend_trip_completed';

function shareMessage(firstName: string, link: string): string {
  const name = firstName.trim() || 'A friend';
  return `${name} gave you $25 off your first trip\nRent cars from people across Manitoba and Saskatchewan.\n${link}`;
}

function InviteBody() {
  const { me } = useAccount();
  const toast = useToast();
  const phone = usePhone();
  const [summary, setSummary] = useState<ReferralSummary | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [celebrate, setCelebrate] = useState<{ amount: number; name: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    void getReferralsSummary()
      .then((row) => {
        if (cancelled) return;
        setSummary(row);
        const earned = (row.ledger || []).find((item) => item.reason === EARNED);
        if (!earned) return;
        let seen = '';
        try {
          seen = localStorage.getItem(SEEN_KEY) || '';
        } catch {
          seen = 'skip';
        }
        if (!seen) {
          try {
            localStorage.setItem(SEEN_KEY, earned.id);
          } catch {
            /* ignore */
          }
          return;
        }
        if (seen !== earned.id) {
          const friend = row.invites?.find((inv) => inv.userId === earned.friendUserId);
          setCelebrate({ amount: Math.abs(moneyAmount(earned.amount)) || 25, name: friend?.name || 'Your friend' });
          try {
            localStorage.setItem(SEEN_KEY, earned.id);
          } catch {
            /* ignore */
          }
        }
      })
      .catch(() => {
        if (!cancelled) setSummary(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const code = summary?.referralCode || me.referralCode || '';
  const link = code ? publicWebUrl(`/i/${encodeURIComponent(code)}`) : '';
  const displayLink = link.replace(/^https?:\/\//, '');
  const text = shareMessage(me.firstName || '', link);
  const stats = summary?.stats;
  const coming = Number(stats?.pendingCount || 0) * 25;

  const copy = async (which: 'link' | 'share') => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(which === 'link' ? link : text);
      toast.show('Link copied');
      trackEvent(which === 'link' ? 'invite_link_copied' : 'invite_shared', which === 'link' ? undefined : { method: 'copy' });
    } catch {
      toast.show('Couldn’t copy the link. Select it and copy.', 'error');
    }
  };

  const nativeShare = async () => {
    if (!link || !navigator.share) {
      setShareOpen(true);
      return;
    }
    try {
      await navigator.share({ title: 'Rent Your Ride', text, url: link });
      trackEvent('invite_shared', { method: 'sheet' });
    } catch {
      /* dismissed */
    }
  };

  const onShare = () => {
    if (phone) void nativeShare();
    else setShareOpen(true);
  };

  return (
    <div className="acct-page">
      <h1 className="acct-title">Invite friends</h1>
      <p className="acct-lead">Give $25, get $25</p>
      <p>Invite a friend to Rent Your Ride. They save on their first trip, and you get credit when they take it.</p>

      <div className="acct-linkbox">
        <span>{displayLink || 'Your invite link will show here.'}</span>
        <div className="acct-actions">
          <Button variant="secondary" size="sm" disabled={!link} onClick={() => void copy('link')}>Copy link</Button>
          <Button size="sm" disabled={!link} onClick={onShare}>Share</Button>
        </div>
      </div>

      <ol className="acct-steps">
        <li><b>1</b><span><b>Share your link</b>Text it, email it, post it.</span></li>
        <li><b>2</b><span><b>Your friend signs up</b>They get $25 off their first trip.</span></li>
        <li><b>3</b><span><b>You get $25</b>When their first trip ends.</span></li>
      </ol>

      <div className="acct-stats acct-stats--dark">
        <div><b>{formatMoney(stats?.earnedDollars || 0).replace('.00', '')}</b><span>Earned</span></div>
        <div><b>{formatMoney(coming).replace('.00', '')}</b><span>Coming</span></div>
        <div><b>{stats?.invitedCount ?? summary?.invites?.length ?? 0}</b><span>Friends joined</span></div>
      </div>

      <section>
        <h2 className="acct-section">Your invites</h2>
        {(summary?.invites || []).length === 0 ? <p className="acct-muted">Friends you invite will show up here.</p> : null}
        <ul className="acct-invites">
          {(summary?.invites || []).map((row) => (
            <li key={row.userId}>
              <span className="acct-initial" aria-hidden="true">{(row.name || '?').charAt(0).toUpperCase()}</span>
              <span>
                <b>{row.name}</b>
                <span className="acct-muted">
                  {row.status === 'earned'
                    ? `Took their first trip · ${formatShortDate(row.appliedAt)}`
                    : 'Signed up · first trip soon'}
                </span>
                {row.status === 'invited' ? (
                  <Button variant="secondary" size="sm" onClick={onShare}>Remind</Button>
                ) : null}
              </span>
              <span className={`acct-badge acct-badge--${row.status}`}>
                {row.status === 'earned' ? 'You got $25' : row.status === 'invited' ? 'Invited' : '$25 coming'}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <p className="acct-note">
        You get $25 when a friend’s first trip ends. If they cancel before the trip, there’s no credit yet, but their welcome credit stays for their next try. Credit can’t be cashed out. One welcome credit per new account.
      </p>

      <Dialog open={shareOpen} onClose={() => setShareOpen(false)} title="Share your invite">
        <div className="acct-dialog acct-share">
          <p>{text}</p>
          <a href={`mailto:?subject=${encodeURIComponent(`${me.firstName || 'A friend'} gave you $25 off your first trip`)}&body=${encodeURIComponent(text)}`} onClick={() => trackEvent('invite_shared', { method: 'email' })}>Email</a>
          <a href={`sms:?&body=${encodeURIComponent(text)}`} onClick={() => trackEvent('invite_shared', { method: 'text' })}>Text</a>
          <button type="button" onClick={() => void copy('share')}>Copy link</button>
          <button type="button" onClick={() => void nativeShare()}>More</button>
        </div>
      </Dialog>

      <Dialog open={!!celebrate} onClose={() => setCelebrate(null)} title={`You got $${celebrate ? Math.round(celebrate.amount) : 25}`}>
        <div className="acct-dialog">
          <p>{celebrate?.name || 'Your friend'} just finished their first trip. Your credit is ready and comes off your next trip automatically.</p>
          <p className="acct-chips">
            <span>{formatMoney(summary?.creditsBalance)} credit</span>
            <span>{stats?.invitedCount ?? 0} friends joined</span>
          </p>
          <div className="acct-actions">
            <Button href="/find-your-car">Find a ride</Button>
            <Button variant="secondary" onClick={() => setCelebrate(null)}>Invite more friends</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

export default function InvitePage() {
  return (
    <AccountShell title="Invite friends">
      <InviteBody />
    </AccountShell>
  );
}
