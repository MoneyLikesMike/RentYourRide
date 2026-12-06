import type { ReactNode } from 'react';
import { cx } from './cx';

type ChipProps = {
  selected?: boolean;
  onClick?: () => void;
  icon?: ReactNode;
  children: ReactNode;
  disabled?: boolean;
  /** Use inside ChipGroup(single): exposes radio semantics. */
  role?: 'radio' | 'checkbox' | 'button';
};

/** Full-capsule filter chip. Selected = dark fill. */
export function Chip({ selected, onClick, icon, children, disabled, role }: ChipProps) {
  return (
    <button
      type="button"
      className={cx('ui-chip', selected && 'ui-chip--on')}
      aria-pressed={role ? undefined : selected}
      aria-checked={role ? selected : undefined}
      role={role}
      disabled={disabled}
      onClick={onClick}
    >
      {icon ? <span className="ui-chip__icon">{icon}</span> : null}
      {children}
    </button>
  );
}

type Option = { value: string; label: ReactNode; icon?: ReactNode };

type GroupProps = {
  options: Option[];
  label: string;
} & (
  | { multiple?: false; value: string | null; onChange: (value: string) => void }
  | { multiple: true; value: string[]; onChange: (value: string[]) => void }
);

/** Wrapping set of chips; single-select (radio) or multi-select (checkbox). */
export function ChipGroup(props: GroupProps) {
  const { options, label } = props;
  return (
    <div className="ui-chips" role={props.multiple ? 'group' : 'radiogroup'} aria-label={label}>
      {options.map((o) => {
        const selected = props.multiple
          ? props.value.includes(o.value)
          : props.value === o.value;
        return (
          <Chip
            key={o.value}
            icon={o.icon}
            selected={selected}
            role={props.multiple ? undefined : 'radio'}
            onClick={() => {
              if (props.multiple) {
                props.onChange(
                  selected ? props.value.filter((v) => v !== o.value) : [...props.value, o.value],
                );
              } else {
                props.onChange(o.value);
              }
            }}
          >
            {o.label}
          </Chip>
        );
      })}
    </div>
  );
}

export default Chip;
