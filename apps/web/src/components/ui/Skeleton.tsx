import type { CSSProperties } from 'react';

type Props = {
  width?: number | string;
  height?: number | string;
  /** Pixel radius, or "pill" / "circle". */
  radius?: number | 'pill' | 'circle';
  style?: CSSProperties;
};

/** Shimmering placeholder; static under Reduce Motion. */
export default function Skeleton({ width = '100%', height = 16, radius = 12, style }: Props) {
  const r = radius === 'pill' ? 999 : radius === 'circle' ? '50%' : radius;
  return (
    <span
      className="ui-skeleton"
      aria-hidden="true"
      style={{ width, height, borderRadius: r, ...style }}
    />
  );
}
