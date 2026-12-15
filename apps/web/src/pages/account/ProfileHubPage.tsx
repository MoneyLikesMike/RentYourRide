import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { listHostListings } from '../../api/hostListings';
import { getPublicProfile } from '../../api/users';
import AccountShell, { useAccount } from '../../components/account/AccountShell';
import { joinedYear, livesIn, ridesDetail } from '../../components/account/format';
import LogoutDialog from '../../components/account/LogoutDialog';
import { ACCOUNT_NAV } from '../../components/account/nav';
import {
  Avatar,
  Button,
  Card,
  CardIcon,
  CheckIcon,
  ChevronIcon,
  HelpIcon,
  KeyIcon,
  ListGroup,
  ListRow,
  PhoneIcon,
  Pill,
  ProfileIcon,
  StarIcon,
  TripsIcon,
} from '../../components/ui';

function HubBody() {
  const { me } = useAccount();
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [reviews, setReviews] = useState<number | null>(null);
  const [trips, setTrips] = useState<number | null>(null);
  const [listed, setListed] = useState(0);
  const [drafts, setDrafts] = useState(0);
  const [ridesFailed, setRidesFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const profile = await getPublicProfile(me.id);
        if (!cancelled) {
          setReviews(profile.reviewCount);
          setTrips(profile.tripCount);
        }
      } catch {
        if (!cancelled) {
          setReviews(null);
          setTrips(null);
        }
      }
      try {
        const rides = await listHostListings();
        if (!cancelled) {
          setListed(rides.filter((r) => r.published).length);
          setDrafts(rides.filter((r) => !r.published).length);
          setRidesFailed(false);
        }
      } catch {
        // Show the failure; "No rides yet" would be wrong. The row still links to /hosting.
        if (!cancelled) setRidesFailed(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [me.id]);

  const cityLine = livesIn(me.addressCity, me.addressProvince);
  const year = joinedYear(me.createdAt);
  const meta = [cityLine, year ? `Joined ${year}` : ''].filter(Boolean).join(' · ');

  const verified = (ok: boolean) =>
    ok ? (
      <span className="acct-tick" aria-label="Verified">
        <CheckIcon size={16} />
      </span>
    ) : (
      <Pill tone="yellow">To do</Pill>
    );

  return (
    <div className="acct-page">
      <Card padding="none" className="acct-hero">
        <Avatar url={me.avatarUrl} firstName={me.firstName} lastName={me.lastName} size={88} />
        <div className="acct-hero__text">
          <h1 className="acct-hero__name">{me.firstName || 'Profile'}</h1>
          {meta ? <p className="acct-muted">{meta}</p> : null}
          <div className="acct-hero__links">
            <Button href="/profile/public" variant="ghost" size="sm">
              See your public profile
            </Button>
          </div>
        </div>
        <Button href="/profile/personal-info" variant="secondary" className="acct-hero__edit">
          Edit profile
        </Button>
      </Card>

      {!me.licenseVerified ? (
        <Link to="/verify-licence" className="acct-licence">
          <span className="acct-licence__icon" aria-hidden="true">
            <CardIcon size={26} />
          </span>
          <span className="acct-licence__copy">
            <b>Add your driver’s licence</b>
            <span>Needed before your first trip · 1 min</span>
          </span>
          <span className="acct-licence__chev" aria-hidden="true">
            <ChevronIcon />
          </span>
        </Link>
      ) : null}

      <div className="acct-split">
        <section>
          <h2 className="acct-kicker">Verified</h2>
          <ListGroup>
            <ListRow title="Phone number" href="/profile/security" icon={<PhoneIcon size={20} />} right={verified(!!me.phoneVerified)} />
            <ListRow title="Email" href="/profile/security" icon={<ProfileIcon size={20} />} right={verified(!!me.emailVerified)} />
            <ListRow
              title="Driver’s licence"
              href={me.licenseVerified ? '/profile/security' : '/verify-licence'}
              icon={<KeyIcon size={20} />}
              right={verified(!!me.licenseVerified)}
            />
          </ListGroup>
        </section>
        <section>
          <h2 className="acct-kicker">Activity</h2>
          <ListGroup>
            <ListRow title="Reviews" icon={<StarIcon size={18} />} right={<span className="acct-count">{reviews ?? '—'}</span>} />
            <ListRow title="Trips" icon={<TripsIcon size={18} />} right={<span className="acct-count">{trips ?? '—'}</span>} />
            <ListRow title="Invite friends" sub="Give $25, get $25" href="/profile/invite" chevron />
          </ListGroup>
        </section>
      </div>

      <div className="acct-phone-only">
        <h2 className="acct-kicker">Account</h2>
        <ListGroup>
          {ACCOUNT_NAV.filter((item) => item.to !== '/profile').map((item) => (
            <ListRow key={item.to} title={item.label} href={item.to} icon={item.icon} chevron />
          ))}
        </ListGroup>
      </div>

      <section>
        <h2 className="acct-kicker">Hosting</h2>
        <ListGroup>
          <ListRow title="Your rides" sub={ridesDetail(listed, drafts, ridesFailed)} href="/hosting" chevron />
          <ListRow title="Payouts" href="/hosting/payouts" chevron />
        </ListGroup>
      </section>

      <section className="acct-desk-only">
        <ListGroup>
          <ListRow title="Help" href="/help" chevron icon={<HelpIcon size={18} />} />
        </ListGroup>
      </section>

      <button type="button" className="acct-logout" onClick={() => setLogoutOpen(true)}>
        Log out
      </button>
      <LogoutDialog open={logoutOpen} onClose={() => setLogoutOpen(false)} />
    </div>
  );
}

export default function ProfileHubPage() {
  return (
    <AccountShell title="Profile">
      <HubBody />
    </AccountShell>
  );
}
