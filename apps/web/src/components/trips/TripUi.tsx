import { useEffect, useState, type ReactNode } from 'react';
import { isDesktopDevice } from '../../utils/webOrigin';

/** True on a computer (≥ 768 wide, no touch). Re-checks when the window is resized. */
export function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(isDesktopDevice);
  useEffect(() => {
    const sync = () => setDesktop(isDesktopDevice());
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, []);
  return desktop;
}

/** Re-renders every `ms` so countdowns stay current. */
export function useNow(ms = 30000): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}
import { Link } from 'react-router-dom';
import { resolveAvatarUrl } from '../../api/users';
import PageMeta from '../PageMeta';
import { BackIcon, Button, ChevronIcon, Dialog, PageShell } from '../ui';
import { cx } from '../ui/cx';

/** Two-column trip layout: main cards on the left, phone hand-off and help on the right (stacked on phones). */
export function TripLayout({ back = '/profile/trips', backLabel = 'Trips', main, aside }: {
  back?: string;
  backLabel?: string;
  main: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <PageShell width="content" pageBg="headerStrip">
      <PageMeta title="Trip | Rent Your Ride" noindex />
      <div className="trip-page">
        <Link to={back} className="trip-page__back">
          <BackIcon size={16} /> {backLabel}
        </Link>
        <div className={cx('trip-page__grid', !aside && 'trip-page__grid--single')}>
          <div className="trip-page__main">{main}</div>
          {aside ? <aside className="trip-page__aside">{aside}</aside> : null}
        </div>
      </div>
    </PageShell>
  );
}

export function TripCardBox({ title, action, children, className, tone }: {
  title?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  tone?: 'warn' | 'yellow';
}) {
  return (
    <section className={cx('trip-box', tone && `trip-box--${tone}`, className)}>
      {title || action ? (
        <div className="trip-box__head">
          {title ? <h2 className="trip-box__title">{title}</h2> : <span />}
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export type QuickAction = { icon: ReactNode; label: string; onClick?: () => void; href?: string; external?: boolean; disabled?: boolean };

export function QuickActions({ actions, className }: { actions: QuickAction[]; className?: string }) {
  return (
    <div className={cx('trip-quick', className)}>
      {actions.map((a) => {
        const inner = (
          <>
            <span className="trip-quick__icon" aria-hidden>{a.icon}</span>
            <span className="trip-quick__label">{a.label}</span>
          </>
        );
        if (a.href && a.external) {
          return (
            <a key={a.label} className="trip-quick__item" href={a.href} target="_blank" rel="noreferrer">
              {inner}
            </a>
          );
        }
        if (a.href) {
          return (
            <Link key={a.label} className="trip-quick__item" to={a.href} state={{ fromTrip: true }}>
              {inner}
            </Link>
          );
        }
        return (
          <button key={a.label} type="button" className="trip-quick__item" onClick={a.onClick} disabled={a.disabled}>
            {inner}
          </button>
        );
      })}
    </div>
  );
}

/** Label on the left, value and detail on the right (Pickup and return, Your trip). */
export function FactRow({ label, value, detail }: { label: ReactNode; value: ReactNode; detail?: ReactNode }) {
  return (
    <div className="trip-fact">
      <dt className="trip-fact__label">{label}</dt>
      <dd className="trip-fact__value">
        <span>{value}</span>
        {detail ? <span className="trip-fact__detail">{detail}</span> : null}
      </dd>
    </div>
  );
}

export function IconLine({ icon, title, detail, end }: { icon: ReactNode; title: ReactNode; detail?: ReactNode; end?: ReactNode }) {
  return (
    <div className="trip-iconline">
      <span className="trip-iconline__icon" aria-hidden>{icon}</span>
      <span className="trip-iconline__copy">
        <span className="trip-iconline__title">{title}</span>
        {detail ? <span className="trip-iconline__detail">{detail}</span> : null}
      </span>
      {end}
    </div>
  );
}

/** A row that opens something (Documents, help, the host). */
export function LinkRow({ icon, title, detail, href, onClick, state }: {
  icon: ReactNode;
  title: ReactNode;
  detail?: ReactNode;
  href?: string;
  onClick?: () => void;
  state?: unknown;
}) {
  const inner = (
    <>
      <span className="trip-iconline__icon" aria-hidden>{icon}</span>
      <span className="trip-iconline__copy">
        <span className="trip-iconline__title">{title}</span>
        {detail ? <span className="trip-iconline__detail">{detail}</span> : null}
      </span>
      <ChevronIcon size={16} className="trip-linkrow__chev" />
    </>
  );
  if (href) {
    return (
      <Link to={href} state={state} className="trip-iconline trip-linkrow">
        {inner}
      </Link>
    );
  }
  return (
    <button type="button" className="trip-iconline trip-linkrow" onClick={onClick}>
      {inner}
    </button>
  );
}

export function PersonCard({ name, role, meta, photo, action, href }: {
  name: string;
  role: string;
  meta?: string;
  photo?: string | null;
  action?: ReactNode;
  /** Public profile, when we have the other person’s id. */
  href?: string;
}) {
  const src = resolveAvatarUrl(photo || null);
  const identity = (
    <>
      {src ? (
        <img className="trip-person__avatar" src={src} alt="" />
      ) : (
        <span className="trip-person__avatar trip-person__avatar--initial" aria-hidden>
          {(name || '?').charAt(0).toUpperCase()}
        </span>
      )}
      <span className="trip-person__copy">
        <span className="trip-person__name">{name}</span>
        <span className="trip-person__meta">{[role, meta].filter(Boolean).join(' · ')}</span>
      </span>
    </>
  );
  return (
    <div className="trip-person">
      {href ? (
        <Link to={href} className="trip-person__link">
          {identity}
        </Link>
      ) : (
        identity
      )}
      {action}
    </div>
  );
}

export function mediaSrc(uri: string): string {
  return resolveAvatarUrl(uri) || uri;
}

/** A strip of photo thumbnails, "+9" on the last, opening a labelled lightbox. */
export function PhotoStrip({ title, when, photos, show = 3 }: { title: string; when?: string; photos: string[]; show?: number }) {
  const [open, setOpen] = useState<number | null>(null);
  if (!photos.length) return null;
  const visible = photos.slice(0, show);
  const more = photos.length - visible.length;
  return (
    <div className="trip-photos">
      <p className="trip-photos__head">
        {title}
        {when ? <span> · {when}</span> : null}
      </p>
      <div className="trip-photos__row">
        {visible.map((uri, i) => (
          <button
            key={uri + i}
            type="button"
            className="trip-photos__thumb"
            onClick={() => setOpen(i)}
            aria-label={`${title} photo ${i + 1} of ${photos.length}`}
          >
            <img src={mediaSrc(uri)} alt="" loading="lazy" />
            {i === visible.length - 1 && more > 0 ? <span className="trip-photos__more">+{more}</span> : null}
          </button>
        ))}
      </div>
      <Lightbox title={title} photos={photos} index={open} onIndex={setOpen} />
    </div>
  );
}

export function Lightbox({ title, photos, index, onIndex, captions }: {
  title: string;
  photos: string[];
  index: number | null;
  onIndex: (i: number | null) => void;
  captions?: string[];
}) {
  if (index == null) return null;
  const i = Math.max(0, Math.min(photos.length - 1, index));
  return (
    <Dialog open onClose={() => onIndex(null)} title={`${title} · ${i + 1} of ${photos.length}`} variant="wide">
      <div className="trip-lightbox">
        <img src={mediaSrc(photos[i])} alt={captions?.[i] || `${title} photo ${i + 1}`} />
        {captions?.[i] ? <p className="trip-lightbox__caption">{captions[i]}</p> : null}
        <div className="trip-lightbox__nav">
          <Button variant="secondary" size="sm" disabled={i === 0} onClick={() => onIndex(i - 1)}>
            Previous
          </Button>
          <Button variant="secondary" size="sm" disabled={i === photos.length - 1} onClick={() => onIndex(i + 1)}>
            Next
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

/** Title block for a trip. Host trip boards omit the large car photo (`media={false}`). */
export function TripHero({
  photo,
  alt,
  children,
  media = true,
}: {
  photo?: string | null;
  alt: string;
  children: ReactNode;
  media?: boolean;
}) {
  return (
    <section className={cx('trip-hero', !media && 'trip-hero--title')}>
      {media ? (
        <div className="trip-hero__media">
          {photo ? <img src={photo} alt={alt} /> : <span className="trip-photo--empty" aria-hidden />}
        </div>
      ) : null}
      <div className="trip-hero__copy">{children}</div>
    </section>
  );
}

export function StatusChip({ label, tone = 'mint' }: { label: string; tone?: 'mint' | 'yellow' | 'grey' | 'warn' }) {
  return <span className={`trip-chip trip-chip--${tone}`}>{label}</span>;
}
