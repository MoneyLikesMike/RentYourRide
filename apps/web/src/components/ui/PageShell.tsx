import type { ReactNode } from 'react';
import SiteFooter from './SiteFooter';
import SiteHeader from './SiteHeader';
import TabBar from './TabBar';
import { useRegisterOwnChrome } from './Chrome';
import { cx } from './cx';

type Props = {
  children: ReactNode;
  /** Header over a photo/gradient (hero) or plain. */
  headerTone?: 'default' | 'hero';
  /** content = 1200 max with padding; narrow = auth/state column; center = vertically-start centred card; bleed = none. */
  width?: 'content' | 'narrow' | 'center' | 'bleed';
  /**
   * Page background (DESIGN-FIDELITY §1).
   * - white: `--ui-bg` (home, search, listing, guest trips)
   * - page: full `--ui-page` teal (profile hub, auth, checkout, check-in)
   * - headerStrip: 88px `--ui-page` behind the header, then white (account/hosting/trips/messages)
   * `tinted` is an alias for `page` (kept for call sites).
   */
  pageBg?: 'white' | 'page' | 'headerStrip';
  /** @deprecated Prefer pageBg="page". */
  tinted?: boolean;
  hideHeader?: boolean;
  hideFooter?: boolean;
  /** Floating tab bar on phones (signed-in app pages). */
  tabBar?: boolean;
};

/** Header, main column and footer, with the phone tab bar when signed in. */
export default function PageShell({
  children,
  headerTone = 'default',
  width = 'content',
  pageBg,
  tinted,
  hideHeader,
  hideFooter,
  tabBar,
}: Props) {
  useRegisterOwnChrome();
  const bg = pageBg ?? (tinted ? 'page' : 'white');
  return (
    <div
      className={cx(
        'ui-shell',
        bg === 'page' && 'ui-shell--page',
        bg === 'headerStrip' && 'ui-shell--header-strip',
        tabBar && 'ui-shell--tabbed',
      )}
    >
      {hideHeader ? null : <SiteHeader tone={headerTone} />}
      <main
        className={cx(
          'ui-shell__main',
          width !== 'bleed' && `ui-shell__main--${width}`,
        )}
      >
        {children}
      </main>
      {hideFooter ? null : <SiteFooter />}
      {tabBar ? <TabBar /> : null}
    </div>
  );
}
