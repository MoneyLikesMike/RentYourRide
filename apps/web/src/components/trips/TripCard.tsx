import { useState, type ReactNode } from 'react';
import SmartLink from '../ui/SmartLink';
import { cx } from '../ui/cx';
import { ChevronIcon, KeyIcon } from '../ui/icons';
import { LineChip, ProgressBar4 } from './parts';

function Photo({ src, alt, className }: { src?: string | null; alt: string; className: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <span className={cx(className, 'trip-photo--empty')} aria-hidden>
        <svg viewBox="0 0 24 24" width="40%" height="40%" fill="none" stroke="currentColor" strokeWidth="1.6">
          <path d="M3.5 15.5v-3l2-5h13l2 5v3M3.5 15.5h17M3.5 15.5v2h2.5v-2M18 15.5v2h2.5v-2M7 12.5h1.5M15.5 12.5H17" />
        </svg>
      </span>
    );
  }
  return <img src={src} alt={alt} className={className} loading="lazy" onError={() => setFailed(true)} />;
}

type BigProps = {
  href: string;
  photo?: string | null;
  title: string;
  detail?: ReactNode;
  detailTone?: 'warn';
  status?: string;
  statusTone?: 'yellow' | 'light' | 'teal';
  progress: number;
  actions?: ReactNode;
  note?: ReactNode;
};

/** A trip happening now or today: photo, title, details, four-step progress and its buttons. */
export function TripCardBig({ href, photo, title, detail, detailTone, status, statusTone = 'light', progress, actions, note }: BigProps) {
  return (
    <article className="trip-big">
      <SmartLink href={href} className="trip-big__photo" aria-label={`${title}, trip details`}>
        <Photo src={photo} alt={title} className="trip-big__img" />
        {status ? <span className={`trip-big__chip trip-big__chip--${statusTone}`}>{status}</span> : null}
      </SmartLink>
      <div className="trip-big__body">
        {status ? <span className={`trip-big__chip trip-big__chip--${statusTone} trip-big__chip--inline`}>{status}</span> : null}
        <h3 className="trip-big__title">
          <SmartLink href={href}>{title}</SmartLink>
        </h3>
        {detail ? <p className={cx('trip-big__detail', detailTone === 'warn' && 'is-warn')}>{detail}</p> : null}
        <div className="trip-big__steps">
          <ProgressBar4 current={progress} look="steps" />
        </div>
        <div className="trip-big__bars">
          <ProgressBar4 current={progress} />
        </div>
        {actions ? <div className="trip-big__actions">{actions}</div> : null}
        {note ? <p className="trip-big__note">{note}</p> : null}
      </div>
    </article>
  );
}

type RowProps = {
  href: string;
  leading?: 'photo' | 'initial' | 'icon' | 'date';
  photo?: string | null;
  initial?: string;
  date?: { mon: string; day: number } | null;
  title: string;
  detail?: ReactNode;
  chip?: { label: string; tone: 'mint' | 'warn' | 'yellow' | 'star' | 'grey' } | null;
  amount?: string;
  faded?: boolean;
  /** Buttons on the row (host requests: Accept / Decline). */
  actions?: ReactNode;
};

const INITIAL_TONES = ['teal', 'deep', 'ink', 'yellow'];

/** A trip in a list: photo, guest initial, key icon or date block, then the text and a chevron. */
export function TripRow({ href, leading = 'photo', photo, initial, date, title, detail, chip, amount, faded, actions }: RowProps) {
  const letter = (initial || '?').trim().charAt(0).toUpperCase() || '?';
  const tone = INITIAL_TONES[letter.charCodeAt(0) % INITIAL_TONES.length];
  return (
    <div className={cx('trip-row', faded && 'is-faded')}>
      <SmartLink href={href} className="trip-row__link">
        {leading === 'photo' ? <Photo src={photo} alt="" className="trip-row__photo" /> : null}
        {leading === 'initial' ? (
          <span className={`trip-row__initial trip-row__initial--${tone}`} aria-hidden>
            {letter}
          </span>
        ) : null}
        {leading === 'icon' ? (
          <span className="trip-row__key" aria-hidden>
            <KeyIcon size={18} />
          </span>
        ) : null}
        {leading === 'date' ? (
          <span className="trip-row__date" aria-hidden>
            <span>{date?.mon}</span>
            <b>{date?.day}</b>
          </span>
        ) : null}
        <span className="trip-row__text">
          <span className="trip-row__title">{title}</span>
          {detail ? <span className="trip-row__detail">{detail}</span> : null}
          {chip ? <LineChip label={chip.label} tone={chip.tone} /> : null}
        </span>
        {amount ? <span className="trip-row__amount">{amount}</span> : null}
        <ChevronIcon size={18} className="trip-row__chev" />
      </SmartLink>
      {actions ? <div className="trip-row__actions">{actions}</div> : null}
    </div>
  );
}

export { Photo as TripPhoto };
