import type { ReactNode } from 'react';
import { ErrorIcon, InfoIcon, WarningIcon } from './icons';
import { cx } from './cx';

type Props = {
  tone?: 'info' | 'warning' | 'error';
  title?: ReactNode;
  children?: ReactNode;
};

/** Inline message block. Errors are announced to screen readers. */
export default function Note({ tone = 'info', title, children }: Props) {
  const Icon = tone === 'error' ? ErrorIcon : tone === 'warning' ? WarningIcon : InfoIcon;
  return (
    <div
      className={cx('ui-note', tone !== 'info' && `ui-note--${tone}`)}
      role={tone === 'error' ? 'alert' : 'note'}
    >
      <span className="ui-note__icon">
        <Icon size={20} />
      </span>
      <span className="ui-note__body">
        {title ? <b className="ui-note__title">{title}</b> : null}
        {children}
      </span>
    </div>
  );
}
