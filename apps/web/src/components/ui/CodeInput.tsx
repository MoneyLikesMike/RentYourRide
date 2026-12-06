import { useRef, type ClipboardEvent, type KeyboardEvent } from 'react';
import { cx } from './cx';

type Props = {
  value: string;
  onChange: (value: string) => void;
  /** Called once all boxes are filled. */
  onComplete?: (value: string) => void;
  length?: number;
  error?: boolean;
  disabled?: boolean;
  autoFocus?: boolean;
  label?: string;
};

/** Six boxes by default; paste, backspace and arrow keys behave like the app. */
export default function CodeInput({
  value,
  onChange,
  onComplete,
  length = 6,
  error,
  disabled,
  autoFocus,
  label = 'Verification code',
}: Props) {
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const chars = value.slice(0, length).split('');

  const set = (next: string) => {
    const clean = next.replace(/\D/g, '').slice(0, length);
    onChange(clean);
    if (clean.length === length) onComplete?.(clean);
  };

  const onKeyDown = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !chars[i] && i > 0) {
      e.preventDefault();
      set(chars.slice(0, i - 1).join(''));
      refs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && i > 0) {
      refs.current[i - 1]?.focus();
    } else if (e.key === 'ArrowRight' && i < length - 1) {
      refs.current[i + 1]?.focus();
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!text) return;
    e.preventDefault();
    set(text);
    refs.current[Math.min(text.length, length - 1)]?.focus();
  };

  return (
    <div
      className={cx('ui-code', error && 'ui-code--error')}
      style={{ gridTemplateColumns: `repeat(${length}, minmax(0, 1fr))` }}
      role="group"
      aria-label={label}
    >
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          className="ui-code__box"
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          maxLength={i === 0 ? length : 1}
          disabled={disabled}
          autoFocus={autoFocus && i === 0}
          aria-label={`Digit ${i + 1} of ${length}`}
          aria-invalid={error || undefined}
          value={chars[i] ?? ''}
          onChange={(e) => {
            const d = e.target.value.replace(/\D/g, '');
            if (!d) return;
            // SMS autofill drops the whole code into the first box.
            if (d.length > 1) {
              set(d);
              refs.current[Math.min(d.length, length) - 1]?.focus();
              return;
            }
            const next = chars.slice(0, i).join('') + d[d.length - 1] + chars.slice(i + 1).join('');
            set(next);
            if (i < length - 1) refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => onKeyDown(i, e)}
          onPaste={onPaste}
          onFocus={(e) => e.currentTarget.select()}
        />
      ))}
    </div>
  );
}
