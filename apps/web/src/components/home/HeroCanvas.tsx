import { useEffect, useRef } from 'react';

/*
 * Hero landscape for the home page: waves, sky, sun or moon, clouds and a car on the road.
 * Ported from the redesign board (Main.html / MainDark.html). The colours here are the
 * illustration's own palette (canvas cannot read CSS variables per pixel), so they are the
 * brand hexes from constants/theme.js. The page behind it uses tokens.
 */

type Ctx = CanvasRenderingContext2D;

type Opts = {
  top: number;
  carSize: number;
  clear: [number, number];
  sunX: number;
  sunY: number;
  sunR: number | null;
  night: boolean;
};

type Live = { mx: number; hop: number };

const hsh = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function puff(ctx: Ctx, x: number, y: number, s: number, a: number) {
  const bw = s * 3.3;
  const bh = s * 0.95;
  const bx = x - bw / 2;
  const by = y + s * 0.05;
  const domes: Array<[number, number, number]> = [
    [x - s * 0.82, y + s * 0.1, s * 0.62],
    [x + s * 0.05, y - s * 0.28, s * 0.9],
    [x + s * 0.9, y + s * 0.08, s * 0.68],
  ];
  ctx.save();
  ctx.globalAlpha = a;
  const top = y - s * 1.2;
  const bot = by + bh;
  const g = ctx.createLinearGradient(0, top, 0, bot);
  g.addColorStop(0, '#FEFFFF');
  g.addColorStop(0.62, '#FEFFFF');
  g.addColorStop(1, '#E6F5F4');
  ctx.shadowColor = 'rgba(23,37,42,0.10)';
  ctx.shadowBlur = s * 0.5;
  ctx.shadowOffsetY = s * 0.12;
  ctx.beginPath();
  const r = bh / 2;
  ctx.moveTo(bx + r, by);
  ctx.lineTo(bx + bw - r, by);
  ctx.arc(bx + bw - r, by + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(bx + r, by + bh);
  ctx.arc(bx + r, by + r, r, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
  for (const [cx, cy, cr] of domes) {
    ctx.moveTo(cx + cr, cy);
    ctx.arc(cx, cy, cr, 0, Math.PI * 2);
    ctx.closePath();
  }
  ctx.fillStyle = g;
  ctx.fill('nonzero');
  ctx.restore();
}

function drawSky(
  ctx: Ctx,
  w: number,
  h: number,
  t: number,
  o: Opts,
  top: number,
  H: number,
  scroll: number,
  live: Live,
) {
  const S = top;
  if (S < 20) return;
  const mx = live.mx;
  const r = o.sunR != null ? o.sunR : Math.max(13, Math.min(42, S * 0.11));
  const sx = w * o.sunX - mx * 10;
  const sy = Math.max(r * 1.6, S * o.sunY);
  if (o.night) {
    const n = Math.round(Math.max(14, Math.min(170, (w * S) / 2400)));
    for (let i = 0; i < n; i++) {
      const x = (((hsh(i) * w - mx * 5 * (0.4 + hsh(i + 7))) % w) + w) % w;
      const y = 4 + hsh(i + 3) * (S * 0.95 - 4);
      if (Math.hypot(x - sx, y - sy) < r * 2.4) continue;
      const sz = 0.6 + hsh(i + 5) * 1.25;
      const a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * (0.7 + hsh(i + 9) * 2.4) + i * 1.7));
      ctx.globalAlpha = a;
      ctx.fillStyle = i % 11 === 0 ? '#FBAF5D' : '#FEFFFF';
      ctx.beginPath();
      ctx.arc(x, y, sz, 0, 7);
      ctx.fill();
      if (sz > 1.6) {
        ctx.globalAlpha = a * 0.5;
        ctx.fillRect(x - sz * 2.4, y - 0.4, sz * 4.8, 0.8);
        ctx.fillRect(x - 0.4, y - sz * 2.4, 0.8, sz * 4.8);
      }
    }
    ctx.globalAlpha = 1;
    const cyc = 8;
    const k = Math.floor(t / cyc);
    const p = (t % cyc) / 1.2;
    if (p < 1) {
      const x0 = w * (0.12 + 0.45 * hsh(k + 40));
      const y0 = S * (0.1 + 0.25 * hsh(k + 41));
      const L = Math.min(w, S) * 0.5;
      const hx = x0 + p * L;
      const hy = y0 + p * L * 0.38;
      const tl = L * 0.35;
      const g = ctx.createLinearGradient(hx - tl, hy - tl * 0.38, hx, hy);
      g.addColorStop(0, 'rgba(254,255,255,0)');
      g.addColorStop(1, `rgba(254,255,255,${0.9 * Math.sin(p * Math.PI)})`);
      ctx.strokeStyle = g;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx - tl, hy - tl * 0.38);
      ctx.lineTo(hx, hy);
      ctx.stroke();
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(-10, -10, w + 20, h + 20);
    ctx.arc(sx + r * 0.52, sy - r * 0.34, r * 0.88, 0, 7);
    ctx.clip('evenodd');
    ctx.fillStyle = '#DEF2F1';
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(43,122,120,0.16)';
    for (const [dx, dy, rr] of [
      [-0.5, 0.25, 0.16],
      [-0.15, 0.62, 0.11],
      [-0.66, -0.12, 0.09],
    ] as Array<[number, number, number]>) {
      ctx.beginPath();
      ctx.arc(sx + dx * r, sy + dy * r, rr * r, 0, 7);
      ctx.fill();
    }
    ctx.restore();
    const gl = ctx.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 3.4);
    gl.addColorStop(0, 'rgba(222,242,241,0.20)');
    gl.addColorStop(1, 'rgba(222,242,241,0)');
    ctx.fillStyle = gl;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 3.4, 0, 7);
    ctx.fill();
    return;
  }
  const pr = r * (2.7 + 0.25 * Math.sin(t * 1.4));
  const gl = ctx.createRadialGradient(sx, sy, r * 0.8, sx, sy, pr);
  gl.addColorStop(0, 'rgba(251,175,93,0.38)');
  gl.addColorStop(1, 'rgba(251,175,93,0)');
  ctx.fillStyle = gl;
  ctx.beginPath();
  ctx.arc(sx, sy, pr, 0, 7);
  ctx.fill();
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(t * 0.18);
  ctx.strokeStyle = 'rgba(251,175,93,0.55)';
  ctx.lineWidth = Math.max(2, r * 0.11);
  ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const l0 = r * 1.32;
    const l1 = r * (i % 2 ? 1.58 : 1.75);
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * l0, Math.sin(a) * l0);
    ctx.lineTo(Math.cos(a) * l1, Math.sin(a) * l1);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#FBAF5D';
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(254,255,255,0.28)';
  ctx.beginPath();
  ctx.arc(sx - r * 0.28, sy - r * 0.3, r * 0.42, 0, 7);
  ctx.fill();
  puff(ctx, sx - r * 0.5 + Math.sin(t * 0.32) * r * 1.2, sy + r * 0.62, r * 0.62, 0.96);
  const cs = Math.max(9, Math.min(30, H * 0.085));
  const n = Math.ceil(w / 210) + 2;
  const span = w + cs * 8;
  const cl = o.clear;
  for (let i = 0; i < n; i++) {
    const x = ((((i / n) * span + hsh(i + 20) * 70 - scroll * 0.16 - mx * 14) % span) + span) % span - cs * 3;
    const y = top - H * 0.035 + hsh(i + 30) * H * 0.05;
    const s = cs * (0.75 + hsh(i + 31) * 0.5);
    let a = 0.95;
    if (cl) {
      const fx = x / w;
      a *= Math.min(1, Math.max(0, (cl[0] - fx) / 0.07, (fx - cl[1]) / 0.07));
    }
    if (a > 0.01) puff(ctx, x, y, s, a);
  }
}

function drawCar(ctx: Ctx, x: number, y: number, s: number, ang: number, t: number, spin: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang || 0);
  ctx.scale(s / 100, s / 100);
  ctx.translate(0, Math.sin(t * 5) * 0.45);
  ctx.fillStyle = 'rgba(23,37,42,0.16)';
  ctx.beginPath();
  ctx.ellipse(2, 1, 50, 4, 0, 0, 7);
  ctx.fill();
  const body: Array<[number, number]> = [
    [-50, -9], [-51, -18], [-32, -23], [-14, -30], [12, -31], [38, -19], [50, -15], [52, -10], [50, -6], [-46, -6],
  ];
  const path = () => {
    ctx.beginPath();
    body.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.closePath();
  };
  path();
  ctx.fillStyle = '#2B7A78';
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = '#3AAFA9';
  ctx.beginPath();
  ctx.moveTo(-60, -15);
  ctx.lineTo(60, -11);
  ctx.lineTo(60, 0);
  ctx.lineTo(-60, 0);
  ctx.fill();
  ctx.restore();
  path();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#17252A';
  ctx.lineWidth = 2.6;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-26, -23);
  ctx.lineTo(-13, -28.5);
  ctx.lineTo(9, -29);
  ctx.lineTo(30, -20);
  ctx.closePath();
  ctx.fillStyle = '#FEFFFF';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2, -29);
  ctx.lineTo(-4, -22);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-40, -16.5);
  ctx.lineTo(40, -14);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#FEFFFF';
  ctx.beginPath();
  ctx.moveTo(42, -15);
  ctx.lineTo(50, -14);
  ctx.lineTo(47, -11);
  ctx.closePath();
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#FBAF5D';
  ctx.fillRect(-50, -17, 4, 4);
  for (const wx of [-29, 31]) {
    ctx.save();
    ctx.translate(wx, -6);
    ctx.fillStyle = '#17252A';
    ctx.beginPath();
    ctx.arc(0, 0, 10.5, 0, 7);
    ctx.fill();
    ctx.rotate(spin);
    ctx.strokeStyle = '#2B7A78';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, 5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawWaves(ctx: Ctx, w: number, h: number, t: number, o: Opts, live: Live) {
  const NM: Record<string, string> = {
    '#DEF2F1': '#1B3438',
    '#2B7A78': '#24403F',
    '#FEFFFF': '#DEF2F1',
    '#3AAFA9': '#2B7A78',
  };
  const cc = (x: string) => (o.night && NM[x]) || x;
  const top = h * o.top;
  const H = h - top;
  const U = Math.min(Math.max(w, 360), 760);
  const scroll = t * U * 0.11;
  const wave = (x: number, b: number, a: number, k: number, ph: number, par: number) => {
    const X = ((x + scroll * par + live.mx * 46 * par) / U) * Math.PI * 2 * k + ph;
    return top + H * b + H * a * (Math.sin(X) + 0.45 * Math.sin(X * 2.1 + 1.7) + 0.16 * Math.sin(X * 3.4 + 0.4));
  };
  const fillUnder = (c: string, f: (x: number) => number) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-2, h + 2);
    for (let x = -2; x <= w + 4; x += 3) ctx.lineTo(x, f(x));
    ctx.lineTo(w + 4, h + 2);
    ctx.closePath();
    ctx.fill();
  };
  const band = (c: string, b: number, a: number, k: number, ph: number, par: number) =>
    fillUnder(c, (x) => wave(x, b, a, k, ph, par));
  drawSky(ctx, w, h, t, o, top, H, scroll, live);
  band(cc('#DEF2F1'), 0.08, 0.12, 0.55, 0.0, 0.4);
  band(cc('#FBAF5D'), 0.208, 0.1, 0.62, 4.0, 0.8);
  band(cc('#2B7A78'), 0.255, 0.1, 0.62, 4.0, 0.8);
  const rw = Math.max(14, H * 0.15);
  const ry = (x: number) => wave(x, 0.46, 0.075, 0.5, 1.0, 1);
  fillUnder(cc('#DEF2F1'), (x) => ry(x) - Math.max(3, rw * 0.16));
  fillUnder(cc('#FEFFFF'), ry);
  const dash = Math.max(10, rw * 0.7);
  const per = dash * 1.9;
  const off = scroll % per;
  ctx.save();
  ctx.strokeStyle = o.night ? '#FBAF5D' : '#3AAFA9';
  ctx.lineWidth = Math.max(2, rw * 0.09);
  ctx.lineCap = 'round';
  for (let x0 = -off - per; x0 < w + per; x0 += per) {
    ctx.beginPath();
    for (let x = x0; x <= x0 + dash; x += 2) {
      const y = ry(x) + rw * 0.5;
      if (x === x0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
  fillUnder(cc('#2B7A78'), (x) => ry(x) + rw);
  band(cc('#3AAFA9'), 0.74, 0.07, 0.8, 3.0, 1.25);
  band(cc('#DEF2F1'), 0.92, 0.05, 0.66, 5.2, 1.45);
  const cx = w * (w > 700 ? 0.3 : 0.42);
  const cy = ry(cx) + rw * 0.5;
  const ang = Math.atan2(ry(cx + 8) - ry(cx - 8), 16);
  const cs = o.carSize;
  const ht = live.hop > 0 ? (performance.now() - live.hop) / 1000 : 9;
  const hop = ht < 0.55 ? -Math.sin((ht / 0.55) * Math.PI) * cs * 0.22 : 0;
  drawCar(
    ctx,
    cx,
    cy + 2 + hop,
    cs,
    ang + (hop ? -0.06 * Math.sin((ht / 0.55) * Math.PI) : 0),
    t,
    scroll / ((10.5 * cs) / 100),
  );
}

function isNight(): boolean {
  const attr = document.documentElement.getAttribute('data-theme');
  if (attr === 'dark') return true;
  if (attr === 'light') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Final frame used when Reduce Motion is on: still, no loop, no pointer parallax. */
const STILL_T = 2.4;

type HeroCanvasProps = {
  /** Horizon line as a share of the height. */
  top?: number;
  carSize?: number;
  speed?: number;
  className?: string;
};

export default function HeroCanvas({ top = 0.5844, carSize, speed = 1, className = 'hm-hero__canvas' }: HeroCanvasProps = {}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const ctx = el.getContext('2d');
    if (!ctx) return undefined;
    const reduceQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const live: Live = { mx: 0, hop: -1 };
    let tx = 0;
    let raf = 0;
    let visible = true;
    const t0 = performance.now();

    const paint = (t: number) => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (!cw || !ch) return;
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      const narrow = cw < 1100;
      drawWaves(
        ctx,
        cw,
        ch,
        t * speed,
        {
          top,
          carSize: carSize ?? (cw < 700 ? 56 : 78),
          clear: [0.28, 0.72],
          sunX: narrow ? 0.92 : 0.84,
          sunY: narrow ? 0.28 : 0.58,
          sunR: narrow ? 28 : null,
          night: isNight(),
        },
        live,
      );
    };

    const frame = () => {
      raf = 0;
      if (!visible || reduceQuery.matches) return;
      live.mx += (tx - live.mx) * 0.06;
      paint((performance.now() - t0) / 1000);
      raf = requestAnimationFrame(frame);
    };

    const start = () => {
      if (reduceQuery.matches) {
        paint(STILL_T);
        return;
      }
      if (!raf && visible) raf = requestAnimationFrame(frame);
    };

    const onMove = (ev: PointerEvent) => {
      if (reduceQuery.matches) return;
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const x = (ev.clientX - r.left) / r.width;
      const y = (ev.clientY - r.top) / r.height;
      tx = y < -0.8 || y > 1.8 ? 0 : Math.max(-1, Math.min(1, x * 2 - 1));
    };
    const onDown = (ev: PointerEvent) => {
      if (reduceQuery.matches) return;
      const r = el.getBoundingClientRect();
      if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top - 40 && ev.clientY <= r.bottom) {
        live.hop = performance.now();
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerdown', onDown, { passive: true });

    const io = new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      if (visible) start();
    });
    io.observe(el);

    const ro = new ResizeObserver(() => {
      if (reduceQuery.matches) paint(STILL_T);
    });
    ro.observe(el);

    const onSetting = () => {
      if (reduceQuery.matches) {
        cancelAnimationFrame(raf);
        raf = 0;
        paint(STILL_T);
      } else {
        start();
      }
    };
    reduceQuery.addEventListener('change', onSetting);
    const colourQuery = window.matchMedia('(prefers-color-scheme: dark)');
    colourQuery.addEventListener('change', onSetting);
    const mo = new MutationObserver(onSetting);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    start();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      io.disconnect();
      ro.disconnect();
      mo.disconnect();
      reduceQuery.removeEventListener('change', onSetting);
      colourQuery.removeEventListener('change', onSetting);
    };
  }, [top, carSize, speed]);

  return <canvas ref={ref} className={className} aria-hidden="true" />;
}
