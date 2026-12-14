import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CalendarIcon, ChevronIcon, InfoIcon, MapIcon, MessageIcon, WarningIcon } from '../ui';
import {
  durationLabel,
  hostLateText,
  lateCardText,
  lateOptions,
  returnCardLine,
  type ReturnState,
} from '../../utils/returnState';

/** The ride row on top of the return and late states: photo, title, "Hosted by Dana · RYR-1234". */
export function ReturnRide({ photo, title, meta }: { photo?: string | null; title: string; meta: string }) {
  return (
    <div className="ret-ride">
      {photo ? <img src={photo} alt="" /> : <span className="ret-ride__empty" aria-hidden />}
      <span>
        <b>{title}</b>
        <span>{meta}</span>
      </span>
    </div>
  );
}

/** Soon and grace: the dark "Return by" card. Late: the orange card. */
export function ReturnCard({ state }: { state: ReturnState }) {
  if (state.kind === 'late') {
    const text = lateCardText(state);
    return (
      <section className="ret-late" aria-label="Return time passed">
        <p className="ret-late__kicker">
          <WarningIcon size={16} /> {text.kicker}
        </p>
        <p className="ret-late__big">{text.headline}</p>
        <p className="ret-late__body">{text.body}</p>
      </section>
    );
  }
  const soon = state.kind === 'soon';
  return (
    <section className="ret-card" aria-label="Return by">
      <p className="ret-card__label">RETURN BY</p>
      <p className="ret-card__time">
        <b>{state.clock}</b>
        <span>{soon ? `· ${durationLabel(state.minutesLeft)} left` : `· ${durationLabel(state.graceLeft)} of grace left`}</span>
      </p>
      <div
        className="ret-card__bar"
        role="progressbar"
        aria-label="How much of the trip has passed"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(state.progress * 100)}
      >
        <i style={{ width: `${Math.round(state.progress * 100)}%` }} />
      </div>
      <p className="ret-card__line">{returnCardLine(state)}</p>
    </section>
  );
}

function OptionRow({ icon, title, sub, href }: { icon: ReactNode; title: string; sub: string; href: string }) {
  return (
    <Link to={href} className="ret-option">
      <span className="ret-option__icon" aria-hidden>{icon}</span>
      <span className="ret-option__copy">
        <b>{title}</b>
        <span>{sub}</span>
      </span>
      <ChevronIcon size={16} className="ret-option__chev" />
    </Link>
  );
}

/** "Your options" under the late card. */
export function LateOptions({ host, state, extendHref, returnHref }: { host: string; state: ReturnState; extendHref: string; returnHref: string }) {
  const options = lateOptions(host, state);
  return (
    <section className="ret-options" aria-label="Your options">
      <h2 className="ret-options__title">Your options</h2>
      <div className="ret-options__card">
        <OptionRow icon={<CalendarIcon size={20} />} title={options.extend.title} sub={options.extend.sub} href={extendHref} />
        <OptionRow icon={<MapIcon size={20} />} title={options.returnNow.title} sub={options.returnNow.sub} href={returnHref} />
      </div>
      <p className="ret-options__never">{options.never}</p>
    </section>
  );
}

/** Host view: not returned yet. */
export function HostLateCard({
  guest,
  ride,
  state,
  onMessage,
  messageBusy,
  onSupport,
}: {
  guest: string;
  ride: string;
  state: ReturnState;
  onMessage: () => void;
  messageBusy?: boolean;
  onSupport: () => void;
}) {
  const text = hostLateText(guest, ride, state);
  return (
    <>
      <section className="ret-late" aria-label="Not returned yet">
        <p className="ret-late__kicker">
          <WarningIcon size={16} /> {text.kicker}
        </p>
        <p className="ret-late__big">{text.headline}</p>
        <p className="ret-late__body">{text.body}</p>
      </section>
      <div className="ret-options__card">
        <button type="button" className="ret-option" onClick={onMessage} disabled={messageBusy}>
          <span className="ret-option__icon" aria-hidden><MessageIcon size={20} /></span>
          <span className="ret-option__copy">
            <b>{`Message ${guest}`}</b>
          </span>
          <ChevronIcon size={16} className="ret-option__chev" />
        </button>
        <button type="button" className="ret-option" onClick={onSupport}>
          <span className="ret-option__icon" aria-hidden><InfoIcon size={20} /></span>
          <span className="ret-option__copy">
            <b>Can’t reach your guest?</b>
            <span>Contact support</span>
          </span>
          <ChevronIcon size={16} className="ret-option__chev" />
        </button>
      </div>
      <p className="ret-note">{text.note}</p>
    </>
  );
}
