import type { ReactNode } from 'react';
import type { ArtName } from '../illustrations/art.generated';
import { Dialog, Illustration, PageShell } from '../ui';

type Props = {
  title: string;
  subtitle?: ReactNode;
  /** Page, or a dialog over the page the person came from. */
  mode: 'page' | 'dialog';
  onClose?: () => void;
  /** Dialogs that must be answered (e.g. agree to terms) have no close button. */
  dismissible?: boolean;
  wide?: boolean;
  /** Centre text and children (state-like screens). */
  centered?: boolean;
  /** Optional state illustration above the heading (page mode). */
  illustration?: ArtName;
  children: ReactNode;
};

/** One surface for every get-started step: tinted page + white card, or a dialog / phone sheet. */
export default function AuthSurface({
  title,
  subtitle,
  mode,
  onClose,
  dismissible = true,
  wide,
  centered,
  illustration,
  children,
}: Props) {
  if (mode === 'dialog') {
    return (
      <Dialog open title={title} onClose={onClose ?? (() => undefined)} dismissible={dismissible}>
        {subtitle ? <p className="ui-auth__sub ui-auth__sub--dialog">{subtitle}</p> : null}
        {children}
      </Dialog>
    );
  }
  return (
    <PageShell tinted width="center" hideFooter>
      <div className={`ui-auth${wide ? ' ui-auth--wide' : ''}${centered ? ' ui-auth__center' : ''}`}>
        {illustration ? <Illustration name={illustration} size={140} /> : null}
        <div className="ui-auth__head">
          <h1 className="ui-auth__title">{title}</h1>
          {subtitle ? <p className="ui-auth__sub">{subtitle}</p> : null}
        </div>
        {children}
      </div>
    </PageShell>
  );
}
