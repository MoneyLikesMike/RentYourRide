import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CheckIcon, CloseIcon } from './icons';
import { cx } from './cx';

type ToastTone = 'success' | 'error';
type ToastAction = { label: string; onClick: () => void };
type ToastItem = { id: number; message: string; tone: ToastTone; action?: ToastAction };

type ToastApi = {
  show: (message: string, tone?: ToastTone, action?: ToastAction) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/** Wrap the app once; call `useToast().show("Saved")` anywhere. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);

  const show = useCallback((message: string, tone: ToastTone = 'success', action?: ToastAction) => {
    const id = ++seq.current;
    setItems((cur) => [...cur.slice(-2), { id, message, tone, action }]);
    window.setTimeout(() => setItems((cur) => cur.filter((t) => t.id !== id)), action ? 8000 : 4200);
  }, []);

  const api = useMemo(() => ({ show }), [show]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="ui-toasts" role="status" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={cx('ui-toast', t.tone === 'error' && 'ui-toast--error')}>
            <span className="ui-toast__icon" aria-hidden="true">
              {t.tone === 'error' ? <CloseIcon size={14} /> : <CheckIcon size={14} />}
            </span>
            {t.message}
            {t.action ? (
              <button
                type="button"
                className="ui-toast__action"
                onClick={() => {
                  t.action?.onClick();
                  setItems((cur) => cur.filter((item) => item.id !== t.id));
                }}
              >
                {t.action.label}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
