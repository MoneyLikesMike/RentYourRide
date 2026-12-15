import { BellIcon, CalendarIcon, CardIcon, ClockIcon, DocumentIcon, MessageIcon, StarIcon, TagIcon, WarningIcon } from '../ui';

/** Late notices are orange; reminders and everything else are mint. */
export function notificationTone(type: string): 'late' | 'mint' {
  const key = String(type || '').toLowerCase();
  return key.includes('overdue') || key.includes('late') ? 'late' : 'mint';
}

function glyph(type: string) {
  const key = String(type || '').toLowerCase();
  if (key.includes('overdue') || key.includes('late')) return <WarningIcon size={20} />;
  if (key.includes('return_soon') || key.includes('reminder')) return <ClockIcon size={20} />;
  if (key.includes('terms')) return <DocumentIcon size={20} />;
  if (key.includes('message')) return <MessageIcon size={20} />;
  if (key.includes('payout') || key.includes('payment')) return <CardIcon size={20} />;
  if (key.includes('review')) return <StarIcon size={20} />;
  if (key.includes('credit')) return <TagIcon size={20} />;
  if (key.includes('trip') || key.includes('book') || key.includes('return')) return <CalendarIcon size={20} />;
  return <BellIcon size={20} />;
}

/** The 40 px tile in the inbox and the bell. */
export default function NotificationIcon({ type }: { type: string }) {
  return (
    <span className={`acct-inbox__icon${notificationTone(type) === 'late' ? ' acct-inbox__icon--late' : ''}`} aria-hidden="true">
      {glyph(type)}
    </span>
  );
}
