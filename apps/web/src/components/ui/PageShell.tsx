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
  /** Tinted page background behind white cards (auth and state pages). */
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
  tinted,
  hideHeader,
  hideFooter,
  tabBar,
}: Props) {
  useRegisterOwnChrome();
  return (
    <div className={cx('ui-shell', tinted && 'ui-shell--page', tabBar && 'ui-shell--tabbed')}>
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
