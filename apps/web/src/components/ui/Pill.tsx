import type { ReactNode } from 'react';
import { cx } from './cx';

type Props = {
  tone?: 'mint' | 'yellow' | 'grey' | 'red' | 'dark';
  children: ReactNode;
  icon?: ReactNode;
};

/** Small status capsule (Booked, Pending, Declined...). */
export default function Pill({ tone = 'mint', children, icon }: Props) {
  return (
    <span className={cx('ui-pill', `ui-pill--${tone}`)}>
      {icon}
      {children}
    </span>
  );
}
