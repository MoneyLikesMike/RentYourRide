import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './icons';

type Props = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  /** Hide the close button and ignore scrim / Esc (forced choices, e.g. agree to terms). */
  dismissible?: boolean;
  /** Show the title as a heading. Default true; false keeps it screen-reader only. */
  showTitle?: boolean;
  /** Force a theme on the portal (only /dev/ui needs this). */
  theme?: 'light' | 'dark';
  /** drawer = full-height panel on the right (phones: tall sheet). wide = roomier centred modal. */
  variant?: 'default' | 'drawer' | 'wide';
  /** Small element after the title (a count badge). */
  titleExtra?: ReactNode;
};

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/** Centred modal on desktop and tablet, bottom sheet on phones. Portal, focus trap, Esc, scroll lock. */
export default function Dialog({
  open,
  onClose,
  title,
  children,
  dismissible = true,
  showTitle = true,
  theme,
  variant = 'default',
  titleExtra,
}: Props) {
  const ref = useRef<HTMLDivElement | null>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const node = ref.current;
    const items = () => Array.from(node?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
    (items()[0] ?? node)?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && dismissible) {
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const list = items();
      if (list.length === 0) {
        e.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === node)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.body.style.overflow = prevOverflow;
      previous?.focus?.();
    };
  }, [open, dismissible]);

  if (!open) return null;

  return createPortal(
    <div
      className={`ui-dialog-scrim${variant === 'default' ? '' : ` ui-dialog-scrim--${variant}`}`}
      data-theme={theme}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && dismissible) onClose();
      }}
    >
      <div
        ref={ref}
        className={`ui-dialog${variant === 'default' ? '' : ` ui-dialog--${variant}`}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="ui-dialog__handle" aria-hidden="true" />
        <div className="ui-dialog__head">
          {dismissible ? (
            <div className="ui-dialog__bar">
              <span />
              <button
                type="button"
                className="ui-icon-button"
                aria-label="Close"
                onClick={onClose}
              >
                <CloseIcon />
              </button>
            </div>
          ) : null}
          <h2 id={titleId} className={showTitle ? 'ui-dialog__title' : 'ui-sr-only'}>
            {title}
            {titleExtra && showTitle ? <span className="ui-dialog__extra">{titleExtra}</span> : null}
          </h2>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
