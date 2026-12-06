import type { ReactNode } from 'react';
import { HeartIcon, BoltIcon } from './icons';
import { cx } from './cx';
import SmartLink from './SmartLink';

type Props = {
  href: string;
  imageUrl?: string | null;
  title: string;
  /** Second line, e.g. "Winnipeg · 4.9 (12 trips)". */
  sub?: ReactNode;
  /** Third line: type, distance, trip total. */
  meta?: ReactNode;
  /** Highlight (a hovered or selected pin on the map). */
  active?: boolean;
  id?: string;
  onHover?: (hovering: boolean) => void;
  /** Passed to the link (router state, e.g. the trip dates). */
  linkState?: unknown;
  /** Daily price in dollars (already formatted number or string). */
  price: string;
  priceSuffix?: string;
  instantBook?: boolean;
  /** Shown instead of the instant-book bolt on new listings. */
  isNew?: boolean;
  favourite?: boolean;
  /** Omit to hide the heart (e.g. host's own listings). */
  onToggleFavourite?: () => void;
  height?: number;
  className?: string;
};

/** Full-bleed photo card: gradient, glass badge, heart, title and a glass price pill. */
export default function ListingCard({
  href,
  imageUrl,
  title,
  sub,
  meta,
  active,
  id,
  onHover,
  linkState,
  price,
  priceSuffix = '/ day',
  instantBook,
  isNew,
  favourite,
  onToggleFavourite,
  height,
  className,
}: Props) {
  return (
    <article
      id={id}
      className={cx('ui-lcard', active && 'ui-lcard--active', className)}
      style={height ? { height } : undefined}
      onMouseEnter={onHover ? () => onHover(true) : undefined}
      onMouseLeave={onHover ? () => onHover(false) : undefined}
      onFocus={onHover ? () => onHover(true) : undefined}
      onBlur={onHover ? () => onHover(false) : undefined}
    >
      <SmartLink href={href} state={linkState} className="ui-lcard-link" aria-label={`${title}, ${price} ${priceSuffix}`}>
        {imageUrl ? <img className="ui-lcard-img" src={imageUrl} alt="" loading="lazy" /> : null}
        <span className="ui-lcard-shade" />
        {isNew ? (
          <span className="ui-lcard-new ui-glass">New</span>
        ) : instantBook ? (
          <span className="ui-lcard-badge ui-glass" title="Instant book">
            <BoltIcon size={18} />
            <span className="ui-sr-only">Instant book</span>
          </span>
        ) : null}
        <span className="ui-lcard-info">
          <span className="ui-lcard-text">
            <span className="ui-lcard-title">{title}</span>
            {sub ? <span className="ui-lcard-sub">{sub}</span> : null}
            {meta ? <span className="ui-lcard-sub ui-lcard-meta">{meta}</span> : null}
          </span>
          <span className="ui-lcard-price ui-glass">
            <b>{price}</b> <span>{priceSuffix}</span>
          </span>
        </span>
      </SmartLink>
      {onToggleFavourite ? (
        <button
          type="button"
          className="ui-lcard-heart ui-glass"
          aria-label={favourite ? 'Remove from favourites' : 'Save to favourites'}
          aria-pressed={!!favourite}
          onClick={onToggleFavourite}
        >
          <HeartIcon />
        </button>
      ) : null}
    </article>
  );
}
