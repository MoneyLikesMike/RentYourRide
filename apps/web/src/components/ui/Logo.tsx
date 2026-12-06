import { cx } from './cx';
import SmartLink from './SmartLink';

type Props = {
  href?: string;
  /** "auto" swaps teal/white with the theme; "white" is always the white mark (over photos). */
  tone?: 'auto' | 'white';
  className?: string;
};

/** Rent Your Ride wordmark. Teal on light, white on dark. */
export default function Logo({ href = '/', tone = 'auto', className }: Props) {
  return (
    <SmartLink href={href} className={cx('ui-logo', className)} aria-label="Rent Your Ride home">
      {tone === 'white' ? (
        <img src="/logo-white.png" alt="Rent Your Ride" />
      ) : (
        <>
          <img className="ui-logo__light" src="/logo.png" alt="Rent Your Ride" />
          <img className="ui-logo__dark" src="/logo-white.png" alt="" />
        </>
      )}
    </SmartLink>
  );
}
