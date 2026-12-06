import type { ReactNode } from 'react';

type Option = { value: string; label: ReactNode; count?: number };

type Props = {
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  label: string;
};

/** Capsule tabs (Active / Requests / History). `count` shows a small yellow badge. */
export default function Segmented({ options, value, onChange, label }: Props) {
  return (
    <div className="ui-segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count ? <span className="ui-segmented__count">{o.count}</span> : null}
        </button>
      ))}
    </div>
  );
}
