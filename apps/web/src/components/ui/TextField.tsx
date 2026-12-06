import {
  forwardRef,
  useId,
  useState,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';
import { EyeIcon, EyeOffIcon } from './icons';
import { cx } from './cx';

type Common = {
  label: string;
  hint?: ReactNode;
  error?: ReactNode;
  /** Content on the right edge (units, buttons, status). */
  right?: ReactNode;
  className?: string;
};

export type TextFieldProps = Common &
  (
    | ({ multiline?: false } & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'>)
    | ({ multiline: true; rows?: number } & Omit<
        TextareaHTMLAttributes<HTMLTextAreaElement>,
        'className'
      >)
  );

/** Label above the value, inside a soft filled box. Passwords get a show/hide eye. */
const TextField = forwardRef<HTMLInputElement | HTMLTextAreaElement, TextFieldProps>(
  function TextField(props, ref) {
    const { label, hint, error, right, className, multiline, ...rest } = props as Common & {
      multiline?: boolean;
    } & Record<string, unknown>;
    const id = useId();
    const [reveal, setReveal] = useState(false);
    const isPassword = !multiline && rest.type === 'password';
    const describedBy = error || hint ? `${id}-d` : undefined;

    const inputProps = {
      id,
      className: 'ui-field__input',
      'aria-invalid': error ? true : undefined,
      'aria-describedby': describedBy,
      ...rest,
    } as Record<string, unknown>;

    return (
      <div
        className={cx(
          'ui-field',
          error ? 'ui-field--error' : undefined,
          rest.disabled ? 'ui-field--disabled' : undefined,
          className,
        )}
      >
        <label className="ui-field__box" htmlFor={id}>
          <span className="ui-field__body">
            <span className="ui-field__label">{label}</span>
            {multiline ? (
              <textarea
                ref={ref as Ref<HTMLTextAreaElement>}
                rows={(rest.rows as number | undefined) ?? 3}
                {...(inputProps as TextareaHTMLAttributes<HTMLTextAreaElement>)}
              />
            ) : (
              <input
                ref={ref as Ref<HTMLInputElement>}
                {...(inputProps as InputHTMLAttributes<HTMLInputElement>)}
                type={isPassword ? (reveal ? 'text' : 'password') : (rest.type as string)}
              />
            )}
          </span>
          {isPassword ? (
            <button
              type="button"
              className="ui-icon-button ui-icon-button--plain"
              aria-label={reveal ? 'Hide password' : 'Show password'}
              aria-pressed={reveal}
              onClick={() => setReveal((v) => !v)}
            >
              {reveal ? <EyeOffIcon /> : <EyeIcon />}
            </button>
          ) : right ? (
            <span className="ui-field__right">{right}</span>
          ) : null}
        </label>
        {error || hint ? (
          <span
            id={describedBy}
            className={cx('ui-field__hint', error ? 'ui-field__hint--error' : undefined)}
            role={error ? 'alert' : undefined}
          >
            {error || hint}
          </span>
        ) : null}
      </div>
    );
  },
);

export default TextField;
