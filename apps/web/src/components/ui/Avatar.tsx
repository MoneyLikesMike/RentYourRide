import { resolveAvatarUrl } from '../../api/users';
import { userInitials } from '../UserAvatar';

type Props = {
  /** Raw API avatar URL (relative or absolute). */
  url?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  name?: string | null;
  size?: number;
  /** Alt text; leave empty when the name is shown next to it. */
  alt?: string;
};

/** Photo or initials circle. */
export default function Avatar({ url, firstName, lastName, name, size = 40, alt = '' }: Props) {
  const src = resolveAvatarUrl(url);
  const letters = userInitials(name, firstName, lastName) || '?';
  return (
    <span
      className="ui-avatar"
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
    >
      {src ? <img src={src} alt="" /> : letters}
    </span>
  );
}
