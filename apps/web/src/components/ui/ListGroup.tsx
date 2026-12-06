import type { ReactNode } from 'react';
import { ChevronIcon } from './icons';
import { cx } from './cx';
import SmartLink from './SmartLink';

export function ListGroup({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <ul className={cx('ui-list', className)}>
      {Array.isArray(children)
        ? children.filter(Boolean).map((c, i) => <li key={i}>{c}</li>)
        : children
          ? <li>{children}</li>
          : null}
    </ul>
  );
}

type RowProps = {
  title: ReactNode;
  sub?: ReactNode;
  /** Icon in a soft circle on the left. */
  icon?: ReactNode;
  /** Trailing content (Pill, Toggle, value text). */
  right?: ReactNode;
  chevron?: boolean;
  href?: string;
  onClick?: () => void;
};

export function ListRow({ title, sub, icon, right, chevron, href, onClick }: RowProps) {
  const inner = (
    <>
      {icon ? <span className="ui-list-row__icon">{icon}</span> : null}
      <span className="ui-list-row__text">
        <span className="ui-list-row__title">{title}</span>
        {sub ? <span className="ui-list-row__sub">{sub}</span> : null}
      </span>
      {right || chevron ? (
        <span className="ui-list-row__right">
          {right}
          {chevron ? (
            <span className="ui-list-row__chev">
              <ChevronIcon />
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  );
  if (href) {
    return (
      <SmartLink href={href} className="ui-list-row">
        {inner}
      </SmartLink>
    );
  }
  if (onClick) {
    return (
      <button type="button" className="ui-list-row" onClick={onClick}>
        {inner}
      </button>
    );
  }
  return <div className="ui-list-row">{inner}</div>;
}
