import { useEffect, useState } from 'react';
import { listHostListings } from '../../api/hostListings';
import {
  getNotificationSettings,
  patchNotificationSettings,
  type NotificationSettings,
} from '../../api/users';
import AccountShell, { useAccount } from '../../components/account/AccountShell';
import { trackEvent } from '../../utils/analytics';
import { formatPhoneForDisplay } from '../../utils/phoneFormat';
import {
  BellIcon,
  ListGroup,
  ListRow,
  MessageIcon,
  Note,
  PhoneIcon,
  Pill,
  ProfileIcon,
  TagIcon,
  Toggle,
  TripsIcon,
  TruckIcon,
  useToast,
} from '../../components/ui';

type Key = 'textNotif' | 'emailNotif' | 'pushNotif' | 'messages' | 'hosting' | 'reminders' | 'news';

const DEFAULTS: Required<Omit<NotificationSettings, 'newsConsentAt'>> & { newsConsentAt: string | null } = {
  textNotif: true,
  emailNotif: true,
  pushNotif: true,
  messages: true,
  hosting: true,
  reminders: true,
  news: false,
  newsConsentAt: null,
};

function merge(raw: Partial<NotificationSettings> | null | undefined) {
  return {
    textNotif: raw?.textNotif !== false,
    emailNotif: raw?.emailNotif !== false,
    pushNotif: raw?.pushNotif !== false,
    messages: raw?.messages !== false,
    hosting: raw?.hosting !== false,
    reminders: raw?.reminders !== false,
    news: raw?.news === true,
    newsConsentAt: raw?.newsConsentAt ?? null,
  };
}

function SettingsBody() {
  const { me } = useAccount();
  const toast = useToast();
  const [prefs, setPrefs] = useState(DEFAULTS);
  const [hosting, setHosting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getNotificationSettings()
      .then((row) => {
        if (!cancelled) setPrefs(merge(row));
      })
      .catch(() => {
        /* keep defaults */
      });
    void listHostListings()
      .then((rows) => {
        if (!cancelled) setHosting(rows.length >= 1);
      })
      .catch(() => {
        if (!cancelled) setHosting(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = async (key: Key, on: boolean) => {
    const next = { ...prefs, [key]: on };
    setPrefs(next);
    trackEvent('notification_setting_changed', { key, on });
    try {
      const saved = await patchNotificationSettings({ [key]: on });
      setPrefs(merge(saved));
    } catch {
      setPrefs(prefs);
      toast.show('We couldn’t save that setting. Try again.', 'error');
    }
  };

  const phone = me.phone ? formatPhoneForDisplay(me.phone) : '';

  return (
    <div className="acct-page">
      <div className="acct-head">
        <h1 className="acct-title">Notifications</h1>
        <a className="acct-textbtn" href="/notifications" aria-label="Notification inbox">Inbox</a>
      </div>
      <p className="acct-muted">Choose how we reach you and what you hear about.</p>

      <section>
        <h2 className="acct-section">How we reach you</h2>
        <ListGroup>
          <ListRow
            title="Push notifications"
            icon={<BellIcon size={20} />}
            sub="On your phone, in the Rent Your Ride app. The fastest way to hear about a trip."
            right={<Toggle checked={prefs.pushNotif} label="Push notifications" onChange={(on) => void update('pushNotif', on)} />}
          />
          <ListRow
            title="Text messages"
            icon={<PhoneIcon size={20} />}
            sub={phone ? `To ${phone}, for things that can’t wait.` : 'To your mobile number, for things that can’t wait.'}
            right={<Toggle checked={prefs.textNotif} label="Text messages" onChange={(on) => void update('textNotif', on)} />}
          />
          <ListRow
            title="Email"
            icon={<ProfileIcon size={20} />}
            sub={me.email ? `To ${me.email}. Receipts always come here.` : 'Receipts always come here.'}
            right={<Toggle checked={prefs.emailNotif} label="Email" onChange={(on) => void update('emailNotif', on)} />}
          />
        </ListGroup>
      </section>

      <section>
        <h2 className="acct-section">What you hear about</h2>
        <ListGroup>
          <ListRow title="Trips and bookings" icon={<TripsIcon size={20} />} sub="Confirmations, changes, cancellations" right={<Pill>Always on</Pill>} />
          <ListRow
            title="Messages"
            icon={<MessageIcon size={20} />}
            sub="When a host or guest writes to you"
            right={<Toggle checked={prefs.messages} label="Messages" onChange={(on) => void update('messages', on)} />}
          />
          {hosting ? (
            <ListRow
              title="Hosting"
              icon={<TruckIcon size={20} />}
              sub="New requests, extensions and payouts"
              right={<Toggle checked={prefs.hosting} label="Hosting" onChange={(on) => void update('hosting', on)} />}
            />
          ) : null}
          <ListRow
            title="Reminders"
            icon={<BellIcon size={20} />}
            sub="Return time, check-in, reviews"
            right={<Toggle checked={prefs.reminders} label="Reminders" onChange={(on) => void update('reminders', on)} />}
          />
          <ListRow
            title="News and offers"
            icon={<TagIcon size={20} />}
            sub="Tips, deals and Rent Your Ride news. Email only."
            right={<Toggle checked={prefs.news} label="News and offers" onChange={(on) => void update('news', on)} />}
          />
        </ListGroup>
      </section>

      <Note>
        Even with everything off, we still email receipts, cancellations and anything about your safety or your account.
      </Note>
    </div>
  );
}

export default function NotificationSettingsPage() {
  return (
    <AccountShell title="Notifications">
      <SettingsBody />
    </AccountShell>
  );
}
