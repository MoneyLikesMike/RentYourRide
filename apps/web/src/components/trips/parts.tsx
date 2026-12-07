import type { ReactNode } from 'react';
import { cx } from '../ui/cx';
import Toggle from '../ui/Toggle';
import { CheckIcon } from '../ui/icons';

const PARTS = ['Booked', 'Check in', 'Drive', 'Return'];

/**
 * Four-part trip progress. Done and current parts are teal; the current part pulses (held still with
 * Reduce Motion). `steps` is the numbered-dot look used on desktop cards.
 */
export function ProgressBar4({ current = 0, look = 'bars' }: { current?: number; look?: 'bars' | 'steps' }) {
  const label = `Trip progress: ${PARTS[current] ?? PARTS[0]}, step ${current + 1} of 4`;
  if (look === 'steps') {
    return (
      <ol className="trip-steps" aria-label={label}>
        {PARTS.map((part, i) => (
          <li key={part} className={cx('trip-steps__item', i < current && 'is-done', i === current && 'is-now')}>
            <span className="trip-steps__dot" aria-hidden>
              {i < current ? <CheckIcon size={12} /> : i + 1}
            </span>
            {part}
          </li>
        ))}
      </ol>
    );
  }
  return (
    <div className="trip-progress" role="progressbar" aria-valuemin={1} aria-valuemax={4} aria-valuenow={current + 1} aria-label={label}>
      <div className="trip-progress__bars">
        {PARTS.map((part, i) => (
          <span key={part} className={cx('trip-progress__track', i < current && 'is-done', i === current && 'is-now')} />
        ))}
      </div>
      <div className="trip-progress__labels" aria-hidden>
        {PARTS.map((part, i) => (
          <span key={part} className={i <= current ? 'is-on' : undefined}>
            {part}
          </span>
        ))}
      </div>
    </div>
  );
}

export type ReceiptLine = { label: ReactNode; detail?: ReactNode; amount: ReactNode; tone?: 'credit' };

/** Label and amount rows, an optional grey detail, a divider and a bold total. */
export function ReceiptLines({
  lines,
  total,
  className,
}: {
  lines: ReceiptLine[];
  total?: { label: ReactNode; amount: ReactNode };
  className?: string;
}) {
  return (
    <dl className={cx('trip-receipt', className)}>
      {lines.map((line, i) => (
        <div key={i} className="trip-receipt__line">
          <dt>
            <span className="trip-receipt__label">{line.label}</span>
            {line.detail ? <span className="trip-receipt__detail">{line.detail}</span> : null}
          </dt>
          <dd className={line.tone === 'credit' ? 'is-credit' : undefined}>{line.amount}</dd>
        </div>
      ))}
      {total ? (
        <div className="trip-receipt__line trip-receipt__total">
          <dt>{total.label}</dt>
          <dd>{total.amount}</dd>
        </div>
      ) : null}
    </dl>
  );
}

/** One after-trip charge: icon, title, formula, amount and a teal switch. */
export function ChargeSwitchRow({
  icon,
  title,
  detail,
  amount,
  value,
  onChange,
  children,
}: {
  icon?: ReactNode;
  title: string;
  detail?: ReactNode;
  amount: ReactNode;
  value: boolean;
  onChange: (next: boolean) => void;
  /** Photo, note or amount fields shown while the charge is on. */
  children?: ReactNode;
}) {
  return (
    <div className={cx('trip-charge', value && 'is-on')}>
      <div className="trip-charge__row">
        <span className="trip-charge__icon" aria-hidden>
          {icon}
        </span>
        <span className="trip-charge__text">
          <span className="trip-charge__title">{title}</span>
          {detail ? <span className="trip-charge__detail">{detail}</span> : null}
        </span>
        <span className="trip-charge__amount">{amount}</span>
        <Toggle checked={value} onChange={onChange} label={title} />
      </div>
      {value && children ? <div className="trip-charge__more">{children}</div> : null}
    </div>
  );
}

/** Small grey capsules under a celebration title. */
export function StatChips({ chips }: { chips: Array<{ label: string; icon?: ReactNode }> }) {
  if (!chips.length) return null;
  return (
    <ul className="trip-statchips">
      {chips.map((chip) => (
        <li key={chip.label}>
          {chip.icon ? <span aria-hidden>{chip.icon}</span> : null}
          {chip.label}
        </li>
      ))}
    </ul>
  );
}

/** Coloured chip on a list row. */
export function LineChip({ label, tone }: { label: string; tone: 'mint' | 'warn' | 'yellow' | 'star' | 'grey' }) {
  if (tone === 'star') return <span className="trip-linechip trip-linechip--star">★ {label}</span>;
  return <span className={`trip-linechip trip-linechip--${tone}`}>{label}</span>;
}
