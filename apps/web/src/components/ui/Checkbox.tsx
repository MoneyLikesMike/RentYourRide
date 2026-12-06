import type { ReactNode } from 'react';
import { CheckIcon } from './icons';
import { cx } from './cx';

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Label content; may contain links (they stop the toggle from firing). */
  children: ReactNode;
  error?: boolean;
  disabled?: boolean;
  id?: string;
};

/** Square checkbox, 24px, teal when checked. Used for the required terms agreement. */
export default function Checkbox({ checked, onChange, children, error, disabled, id }: Props) {
  return (
    <div
      id={id}
      role="checkbox"
      tabIndex={disabled ? -1 : 0}
      aria-checked={checked}
      aria-disabled={disabled || undefined}
      aria-invalid={error || undefined}
      className={cx('ui-check', error && 'ui-check--error')}
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('a')) return;
        if (!disabled) onChange(!checked);
      }}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          if (!disabled) onChange(!checked);
        }
      }}
    >
      <span className="ui-check__box">
        <CheckIcon size={15} />
      </span>
      <span>{children}</span>
    </div>
  );
}
