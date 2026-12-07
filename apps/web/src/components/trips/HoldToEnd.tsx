import { useEffect, useRef, useState } from 'react';
import Button from '../ui/Button';
import Dialog from '../ui/Dialog';

const HOLD_MS = 1400;
const RADIUS = 68;
const CIRC = 2 * Math.PI * RADIUS;

function buzz(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* not supported */
  }
}

/**
 * Ink circle; the yellow ring fills over 1.4 s while held (mouse, touch, Space or Enter) and empties
 * if let go early. Screen readers get a normal button that opens an "End your trip?" dialog.
 */
export default function HoldToEnd({ onEnd, disabled }: { onEnd: () => void; disabled?: boolean }) {
  const [progress, setProgress] = useState(0);
  const [confirm, setConfirm] = useState(false);
  const frame = useRef<number | null>(null);
  const startedAt = useRef(0);
  const done = useRef(false);
  const holding = useRef(false);
  const fromKey = useRef(false);

  const stop = () => {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  useEffect(() => stop, []);

  const finish = () => {
    if (done.current || disabled) return;
    done.current = true;
    holding.current = false;
    stop();
    setProgress(1);
    buzz([30, 40, 30]);
    onEnd();
  };

  const tick = () => {
    const value = Math.min(1, (performance.now() - startedAt.current) / HOLD_MS);
    setProgress(value);
    if (value >= 1) finish();
    else frame.current = requestAnimationFrame(tick);
  };

  const start = () => {
    if (disabled || done.current || holding.current) return;
    holding.current = true;
    buzz(10);
    startedAt.current = performance.now();
    stop();
    frame.current = requestAnimationFrame(tick);
  };

  const release = () => {
    if (!holding.current || done.current) return;
    holding.current = false;
    stop();
    setProgress(0);
  };

  return (
    <>
      <button
        type="button"
        className="trip-hold"
        disabled={disabled}
        aria-label="Hold to end trip"
        aria-describedby="trip-hold-help"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          start();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onContextMenu={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            fromKey.current = true;
            if (!e.repeat) start();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            release();
          }
        }}
        onClick={(e) => {
          // Assistive tech sends a click with no pointer or key press first.
          if (fromKey.current) {
            fromKey.current = false;
            return;
          }
          if (e.detail === 0 && !holding.current && !done.current) setConfirm(true);
        }}
      >
        <svg viewBox="0 0 150 150" aria-hidden>
          <circle cx="75" cy="75" r={RADIUS} className="trip-hold__track" />
          <circle
            cx="75"
            cy="75"
            r={RADIUS}
            className="trip-hold__ring"
            strokeDasharray={`${CIRC} ${CIRC}`}
            strokeDashoffset={CIRC * (1 - progress)}
            transform="rotate(-90 75 75)"
          />
        </svg>
        <span>
          Hold to
          <br />
          end trip
        </span>
      </button>
      <span id="trip-hold-help" className="ui-sr-only">
        Press and hold for about a second, or activate to confirm in a dialog.
      </span>
      <Dialog open={confirm} onClose={() => setConfirm(false)} title="End your trip?">
        <div className="trip-dialog__actions">
          <Button
            onClick={() => {
              setConfirm(false);
              finish();
            }}
          >
            End trip
          </Button>
          <Button variant="secondary" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
        </div>
      </Dialog>
    </>
  );
}
