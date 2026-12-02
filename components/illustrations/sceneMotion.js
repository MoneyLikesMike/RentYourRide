import { useEffect } from 'react';
import { Easing, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

/** Clock in milliseconds. Reduce Motion jumps to the end and does not loop. */
export function useSceneClock(durationMs, loop, reduce, resetKey = '') {
  const now = useSharedValue(reduce ? durationMs : 0);
  const reduced = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    reduced.value = reduce ? 1 : 0;
    if (reduce) {
      now.value = durationMs;
      return undefined;
    }
    now.value = 0;
    const run = withTiming(durationMs, { duration: durationMs, easing: Easing.linear });
    now.value = loop ? withRepeat(run, -1, false) : run;
    return undefined;
  }, [durationMs, loop, now, reduce, reduced, resetKey]);

  return { now, reduced };
}

function sample(u, a, b) {
  'worklet';
  const c = 3 * a;
  const d = 3 * (b - a) - c;
  const e = 1 - c - d;
  return ((e * u + d) * u + c) * u;
}

function sampleDeriv(u, a, b) {
  'worklet';
  const c = 3 * a;
  const d = 3 * (b - a) - c;
  const e = 1 - c - d;
  return (3 * e * u + 2 * d) * u + c;
}

/** CSS cubic-bezier. y may leave 0–1 while the curve is in progress. */
export function bezierY(t, x1, y1, x2, y2) {
  'worklet';
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  let u = t;
  for (let i = 0; i < 6; i += 1) {
    const dx = sampleDeriv(u, x1, x2);
    if (Math.abs(dx) < 1e-5) break;
    u -= (sample(u, x1, x2) - t) / dx;
    if (u < 0) u = 0;
    if (u > 1) u = 1;
  }
  return sample(u, y1, y2);
}

export function popAt(now, delay, dur) {
  'worklet';
  if (now <= delay) return { o: 0, s: 0.55 };
  if (now >= delay + dur) return { o: 1, s: 1 };
  const y = bezierY((now - delay) / dur, 0.34, 1.56, 0.64, 1);
  return { o: y, s: 0.55 + 0.45 * y };
}

export function ease(now, delay, dur, x1, y1, x2, y2) {
  'worklet';
  if (now <= delay) return 0;
  if (now >= delay + dur) return 1;
  return bezierY((now - delay) / dur, x1, y1, x2, y2);
}

function cubic(p0, c1, c2, p1, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * p1.x,
    y: u * u * u * p0.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * p1.y,
  };
}

/** Flattened arc-length table: [x0,y0,len0, x1,y1,len1, ...]. */
export function arcTable(p0, c1, c2, p1, steps = 40) {
  const out = [];
  let len = 0;
  let prev = p0;
  for (let i = 0; i <= steps; i += 1) {
    const pt = cubic(p0, c1, c2, p1, i / steps);
    if (i) len += Math.hypot(pt.x - prev.x, pt.y - prev.y);
    out.push(pt.x, pt.y, len);
    prev = pt;
  }
  out.total = len;
  return out;
}

export function pointAlong(table, dist01) {
  'worklet';
  const target = Math.min(1, Math.max(0, dist01)) * table[table.length - 1];
  let i = 0;
  while (i + 5 < table.length && table[i + 5] < target) i += 3;
  const len0 = table[i + 2];
  const len1 = table[i + 5] || len0;
  const span = len1 - len0 || 1;
  const u = (target - len0) / span;
  return {
    x: table[i] + (table[i + 3] - table[i]) * u,
    y: table[i + 1] + (table[i + 4] - table[i + 1]) * u,
  };
}

const CONFETTI_COLORS = ['#FBAF5D', '#3AAFA9', '#2B7A78', '#FBAF5D', '#3AAFA9', '#FBAF5D', '#2B7A78', '#3AAFA9', '#FBAF5D', '#DEF2F1', '#3AAFA9', '#FBAF5D', '#2B7A78', '#FBAF5D', '#3AAFA9', '#FBAF5D'];

export const CONFETTI = CONFETTI_COLORS.map((color, i) => {
  const n = CONFETTI_COLORS.length;
  const angle = (-168 + i * (156 / (n - 1))) * (Math.PI / 180);
  const dist = 56 + ((i * 37) % 4) * 12;
  return {
    color,
    kind: i % 3,
    dx: dist * Math.cos(angle),
    dy: dist * Math.sin(angle),
    rot: (i * 97) % 420 - 210,
    delay: (i % 5) * 50,
  };
});

/** ibCf, 2.2s, played once. Hidden when Reduce Motion is on. */
export function confettiAt(now, start, piece, reduced) {
  'worklet';
  if (reduced) return { o: 0, x: 0, y: 0, r: 0, s: 0.3 };
  const t = (now - (start + piece.delay)) / 2200;
  if (t <= 0 || t >= 1) return { o: 0, x: 0, y: 0, r: 0, s: 0.3 };
  const u = bezierY(t, 0.2, 0.6, 0.4, 1);
  let o = 0;
  let x = 0;
  let y = 0;
  let r = 0;
  let s = 0.3;
  if (u < 0.08) {
    o = u / 0.08;
  } else if (u < 0.35) {
    const k = (u - 0.08) / 0.27;
    o = 1;
    x = piece.dx * k;
    y = piece.dy * k;
    r = piece.rot * 0.5 * k;
    s = 0.3 + 0.7 * k;
  } else {
    const k = (u - 0.35) / 0.65;
    o = 1 - k;
    x = piece.dx + piece.dx * 0.25 * k;
    y = piece.dy + 46 * k;
    r = piece.rot * (0.5 + 0.5 * k);
    s = 1 - 0.4 * k;
  }
  return { o, x, y, r, s };
}
