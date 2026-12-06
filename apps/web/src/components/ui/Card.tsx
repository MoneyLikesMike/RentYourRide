import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from './cx';

type Props = {
  /** pad = 40px (auth/state panels), md = 24px, none = bring your own. */
  padding?: 'pad' | 'md' | 'none';
  tone?: 'default' | 'flat' | 'fill';
  as?: 'div' | 'section' | 'article';
  children: ReactNode;
} & HTMLAttributes<HTMLElement>;

/** White (night: raised teal) rounded panel with the soft card shadow. */
export default function Card({
  padding = 'md',
  tone = 'default',
  as: Tag = 'div',
  className,
  children,
  ...rest
}: Props) {
  return (
    <Tag
      className={cx(
        'ui-card',
        padding === 'pad' && 'ui-card--pad',
        padding === 'md' && 'ui-card--pad-md',
        tone === 'flat' && 'ui-card--flat',
        tone === 'fill' && 'ui-card--fill',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
