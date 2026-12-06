import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { SpinnerIcon } from './icons';
import { cx } from './cx';
import SmartLink from './SmartLink';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'dark'
  | 'ghost'
  | 'danger'
  | 'white'
  | 'link';

export type ButtonProps = {
  variant?: ButtonVariant;
  size?: 'md' | 'sm';
  /** Leading icon. */
  icon?: ReactNode;
  full?: boolean;
  loading?: boolean;
  disabled?: boolean;
  /** Renders a link instead of a <button>. */
  href?: string;
  target?: string;
  onClick?: ButtonHTMLAttributes<HTMLButtonElement>['onClick'];
  type?: 'button' | 'submit' | 'reset';
  className?: string;
  children?: ReactNode;
} & Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'aria-label' | 'aria-haspopup' | 'aria-expanded' | 'form' | 'id' | 'title'
>;

/** Every button is a full capsule. Primary = teal with a white label. */
const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    icon,
    full,
    loading,
    disabled,
    href,
    target,
    onClick,
    type = 'button',
    className,
    children,
    ...aria
  },
  ref,
) {
  const cls = cx(
    'ui-button',
    `ui-button--${variant}`,
    size === 'sm' && 'ui-button--sm',
    full && 'ui-button--full',
    className,
  );
  const content = (
    <>
      {loading ? (
        <SpinnerIcon size={20} />
      ) : icon ? (
        <span className="ui-button__icon">{icon}</span>
      ) : null}
      {children}
    </>
  );

  if (href && !disabled && !loading) {
    return (
      <SmartLink
        href={href}
        target={target}
        className={cls}
        onClick={onClick as never}
        aria-label={aria['aria-label']}
        id={aria.id}
        title={aria.title}
      >
        {content}
      </SmartLink>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      className={cls}
      disabled={disabled}
      aria-busy={loading || undefined}
      onClick={loading ? undefined : onClick}
      {...aria}
    >
      {content}
    </button>
  );
});

export default Button;
