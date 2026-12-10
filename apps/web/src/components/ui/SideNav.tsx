import type { ReactNode } from 'react';
import SmartLink from './SmartLink';

export type SideNavItem = {
  to: string;
  label: string;
  icon?: ReactNode;
  /** Small count pill at the right. */
  badge?: number;
  /** Match the path exactly. Use this for a parent URL that also prefixes other items. */
  exact?: boolean;
};

type Props = {
  title?: string;
  items: SideNavItem[];
  /** Path of the active item; defaults to the browser path. */
  activePath: string;
  label?: string;
};

/** Profile / trips section navigation. Becomes a horizontal scroller on phones. */
export default function SideNav({ title, items, activePath, label = 'Section' }: Props) {
  return (
    <nav className="ui-sidenav" aria-label={label}>
      {title ? <div className="ui-sidenav__title">{title}</div> : null}
      {items.map((it) => {
        const pathOnly = it.to.split('?')[0] || it.to;
        const active = it.exact
          ? activePath === pathOnly
          : activePath === pathOnly || activePath.startsWith(`${pathOnly}/`);
        return (
          <SmartLink
            key={it.to}
            href={it.to}
            className="ui-sidenav__link"
            aria-current={active ? 'page' : undefined}
          >
            {it.icon ? <span className="ui-sidenav__icon">{it.icon}</span> : null}
            {it.label}
            {it.badge ? (
              <span className="ui-segmented__count ui-sidenav__badge">{it.badge}</span>
            ) : null}
          </SmartLink>
        );
      })}
    </nav>
  );
}
