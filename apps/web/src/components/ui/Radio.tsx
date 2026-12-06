import type { ReactNode } from 'react';
import { cx } from './cx';

type Props = {
  name: string;
  value: string;
  checked: boolean;
  onChange: (value: string) => void;
  title: ReactNode;
  sub?: ReactNode;
  disabled?: boolean;
};

/** Card-style radio: the whole card is the target. Group them with the same `name`. */
export default function Radio({ name, value, checked, onChange, title, sub, disabled }: Props) {
  return (
    <label
      className={cx(
        'ui-radio',
        checked && 'ui-radio--checked',
        disabled && 'ui-radio--disabled',
      )}
    >
      <input
        type="radio"
        className="ui-radio__input"
        name={name}
        value={value}
        checked={checked}
        disabled={disabled}
        onChange={() => onChange(value)}
      />
      <span className="ui-radio__dot" aria-hidden="true" />
      <span className="ui-radio__text">
        <span className="ui-radio__title">{title}</span>
        {sub ? <span className="ui-radio__sub">{sub}</span> : null}
      </span>
    </label>
  );
}
