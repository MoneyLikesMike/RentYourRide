import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cx } from './cx';
import SmartLink from './SmartLink';

type Props = {
  /** Required: icon-only controls need an accessible name. */
  label: string;
  children: ReactNode;
  /** No circle until hover (header icons). */
  plain?: boolean;
  /** Small yellow dot (unread) or a count. */
  badge?: boolean | number;
  href?: string;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'>;

const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton(
  { label, children, plain, badge, href, className, type = 'button', ...rest },
  ref,
) {
  const cls = cx('ui-icon-button', plain && 'ui-icon-button--plain', className);
  const dot =
    badge === true ? (
      <span className="ui-dot" aria-hidden="true" />
    ) : typeof badge === 'number' && badge > 0 ? (
      <span className="ui-dot ui-dot--count" aria-hidden="true">
        {badge > 99 ? '99+' : badge}
      </span>
    ) : null;
  if (href) {
    return (
      <SmartLink href={href} className={cls} aria-label={label} title={label}>
        {children}
        {dot}
      </SmartLink>
    );
  }
  return (
    <button ref={ref} type={type} className={cls} aria-label={label} title={label} {...rest}>
      {children}
      {dot}
    </button>
  );
});

export default IconButton;
