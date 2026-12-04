import { useEffect, useMemo } from 'react';
import { AppState, Pressable, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import {
  Canvas,
  Circle,
  Group,
  LinearGradient,
  Oval,
  Path,
  Skia,
  TwoPointConicalGradient,
  useClock,
  vec,
} from '@shopify/react-native-skia';
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
} from 'react-native-reanimated';
import { useReduceMotion } from './ui/useRiseIn';

const EVEN_ODD = 1;
const CLOUD_COUNT = 8;
const STAR_COUNT = 48;

function hsh(i) {
  'worklet';
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function sceneAt(width, height, t, options) {
  'worklet';
  const top = height * options.top;
  const H = height - top;
  const U = Math.min(Math.max(width, 360), 760);
  const scroll = t * U * 0.11 * options.speed;
  const wave = (x, b, a, k, ph, par) => {
    const X = ((x + scroll * par) / U) * Math.PI * 2 * k + ph;
    return (
      top +
      H * b +
      H * a * (Math.sin(X) + 0.45 * Math.sin(X * 2.1 + 1.7) + 0.16 * Math.sin(X * 3.4 + 0.4))
    );
  };
  return { top, H, scroll, wave };
}

function fillUnder(width, height, yAt) {
  'worklet';
  const path = Skia.Path.Make();
  path.moveTo(-2, height + 2);
  for (let x = -2; x <= width + 4; x += 3) path.lineTo(x, yAt(x));
  path.lineTo(width + 4, height + 2);
  path.close();
  return path;
}

function puffPath(x, y, s) {
  'worklet';
  const path = Skia.Path.Make();
  const bw = s * 3.3;
  const bh = s * 0.95;
  const bx = x - bw / 2;
  const by = y + s * 0.05;
  const r = bh / 2;
  path.addRRect(Skia.RRectXY(Skia.XYWHRect(bx, by, bw, bh), r, r));
  [
    [x - s * 0.82, y + s * 0.1, s * 0.62],
    [x + s * 0.05, y - s * 0.28, s * 0.9],
    [x + s * 0.9, y + s * 0.08, s * 0.68],
  ].forEach(([cx, cy, cr]) => path.addCircle(cx, cy, cr));
  return path;
}

function closed(points) {
  const path = Skia.Path.Make();
  points.forEach(([x, y], index) => (index ? path.lineTo(x, y) : path.moveTo(x, y)));
  path.close();
  return path;
}

function strokeLine(from, to) {
  const path = Skia.Path.Make();
  path.moveTo(from[0], from[1]);
  path.lineTo(to[0], to[1]);
  return path;
}

/**
 * Welcome road. Drawing follows design/redesign/01-get-started/road-scene/roadScene.web.js.
 * Tap hops the car. Reduce Motion holds t = 0. Mouse parallax is omitted.
 */
export default function RoadScene({
  width,
  height,
  top = 0.45,
  carSize = 64,
  carX = 0.42,
  sunX = 0.84,
  sunY = 0.58,
  sunR,
  clear = null,
  night = false,
  speed = 1,
}) {
  const clock = useClock();
  const reduce = useReduceMotion();
  const focused = useIsFocused();
  const playing = useSharedValue(true);
  const time = useSharedValue(0);
  const hopStart = useSharedValue(-1);
  const options = useMemo(
    () => ({ top, carSize, carX, sunX, sunY, sunR: sunR ?? null, clear, night, speed }),
    [top, carSize, carX, sunX, sunY, sunR, clear, night, speed],
  );

  useEffect(() => {
    playing.value = focused && !reduce;
    if (reduce) time.value = 0;
  }, [focused, playing, reduce, time]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      playing.value = state === 'active' && focused && !reduce;
    });
    return () => sub.remove();
  }, [focused, playing, reduce]);

  useAnimatedReaction(
    () => clock.value,
    (now, prev) => {
      if (!playing.value || prev == null) return;
      time.value += (now - prev) / 1000;
    },
  );

  const band = (b, a, k, ph, par) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useDerivedValue(() => {
      const scene = sceneAt(width, height, time.value, options);
      return fillUnder(width, height, (x) => scene.wave(x, b, a, k, ph, par));
    });

  const far = band(0.08, 0.12, 0.55, 0, 0.4);
  const ribbon = band(0.208, 0.1, 0.62, 4, 0.8);
  const deep = band(0.255, 0.1, 0.62, 4, 0.8);
  const near = band(0.74, 0.07, 0.8, 3, 1.25);
  const front = band(0.92, 0.05, 0.66, 5.2, 1.45);

  const roadEdge = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    const rw = Math.max(14, scene.H * 0.15);
    return fillUnder(width, height, (x) => scene.wave(x, 0.46, 0.075, 0.5, 1, 1) - Math.max(3, rw * 0.16));
  });
  const road = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    return fillUnder(width, height, (x) => scene.wave(x, 0.46, 0.075, 0.5, 1, 1));
  });
  const ground = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    const rw = Math.max(14, scene.H * 0.15);
    return fillUnder(width, height, (x) => scene.wave(x, 0.46, 0.075, 0.5, 1, 1) + rw);
  });
  const dashes = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    const rw = Math.max(14, scene.H * 0.15);
    const dash = Math.max(10, rw * 0.7);
    const period = dash * 1.9;
    const off = scene.scroll % period;
    const path = Skia.Path.Make();
    for (let x0 = -off - period; x0 < width + period; x0 += period) {
      let moved = false;
      for (let x = x0; x <= x0 + dash; x += 2) {
        const y = scene.wave(x, 0.46, 0.075, 0.5, 1, 1) + rw * 0.5;
        if (!moved) {
          path.moveTo(x, y);
          moved = true;
        } else path.lineTo(x, y);
      }
    }
    return path;
  });

  const roadWidth = Math.max(14, (height - height * top) * 0.15);
  const dashWidth = Math.max(2, roadWidth * 0.09);

  const car = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    const rw = Math.max(14, scene.H * 0.15);
    const cx = width * options.carX;
    const roadY = (x) => scene.wave(x, 0.46, 0.075, 0.5, 1, 1);
    const cy = roadY(cx) + rw * 0.5;
    const ang = Math.atan2(roadY(cx + 8) - roadY(cx - 8), 16);
    const elapsed = hopStart.value < 0 ? 9 : (Date.now() - hopStart.value) / 1000;
    const hop = elapsed < 0.55 ? -Math.sin((elapsed / 0.55) * Math.PI) * options.carSize * 0.22 : 0;
    const tilt = hop ? -0.06 * Math.sin((elapsed / 0.55) * Math.PI) : 0;
    return [
      { translateX: cx },
      { translateY: cy + 2 + hop },
      { rotate: ang + tilt },
      { scale: options.carSize / 100 },
      { translateY: Math.sin(time.value * 5) * 0.45 },
    ];
  });
  const spin = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    return [{ rotate: scene.scroll / (10.5 * (options.carSize / 100)) }];
  });

  const body = useMemo(
    () => closed([[-50, -9], [-51, -18], [-32, -23], [-14, -30], [12, -31], [38, -19], [50, -15], [52, -10], [50, -6], [-46, -6]]),
    [],
  );
  const lower = useMemo(() => closed([[-60, -15], [60, -11], [60, 0], [-60, 0]]), []);
  const windows = useMemo(() => closed([[-26, -23], [-13, -28.5], [9, -29], [30, -20]]), []);
  const headlight = useMemo(() => closed([[42, -15], [50, -14], [47, -11]]), []);
  const pillar = useMemo(() => strokeLine([-2, -29], [-4, -22]), []);
  const belt = useMemo(() => strokeLine([-40, -16.5], [40, -14]), []);
  const tail = useMemo(() => {
    const path = Skia.Path.Make();
    path.addRect(Skia.XYWHRect(-50, -17, 4, 4));
    return path;
  }, []);
  const spoke = useMemo(() => {
    const path = Skia.Path.Make();
    path.addArc(Skia.XYWHRect(-5, -5, 10, 10), 0, (5 * 180) / Math.PI);
    return path;
  }, []);

  const hop = () => {
    if (!reduce) hopStart.value = Date.now();
  };

  const mint = night ? '#1B3438' : '#DEF2F1';
  const deepTeal = night ? '#24403F' : '#2B7A78';
  const snow = night ? '#DEF2F1' : '#FEFFFF';
  const teal = night ? '#2B7A78' : '#3AAFA9';

  return (
    <Pressable accessible={false} importantForAccessibility="no-hide-descendants" onPress={hop} style={{ width, height }}>
      <Canvas style={StyleSheet.absoluteFill}>
        <Sky width={width} height={height} time={time} options={options} />
        <Path path={far} color={mint} />
        <Path path={ribbon} color="#FBAF5D" />
        <Path path={deep} color={deepTeal} />
        <Path path={roadEdge} color={mint} />
        <Path path={road} color={snow} />
        <Path path={dashes} style="stroke" strokeWidth={dashWidth} strokeCap="round" color={night ? '#FBAF5D' : '#3AAFA9'} />
        <Path path={ground} color={deepTeal} />
        <Path path={near} color={teal} />
        <Path path={front} color={mint} />
        <Group transform={car}>
          <Oval x={-48} y={-3} width={100} height={8} color="rgba(23,37,42,0.16)" />
          <Path path={body} color="#2B7A78" />
          <Group clip={body}>
            <Path path={lower} color="#3AAFA9" />
          </Group>
          <Path path={body} style="stroke" strokeWidth={2.6} color="#17252A" strokeJoin="round" />
          <Path path={windows} color="#FEFFFF" />
          <Path path={windows} style="stroke" strokeWidth={2} color="#17252A" />
          <Path path={pillar} style="stroke" strokeWidth={2} color="#17252A" />
          <Path path={belt} style="stroke" strokeWidth={1.4} color="#17252A" />
          <Path path={headlight} color="#FEFFFF" />
          <Path path={headlight} style="stroke" strokeWidth={1.4} color="#17252A" />
          <Path path={tail} color="#FBAF5D" />
          <Wheel x={-29} spin={spin} spoke={spoke} />
          <Wheel x={31} spin={spin} spoke={spoke} />
        </Group>
      </Canvas>
    </Pressable>
  );
}

function Wheel({ x, spin, spoke }) {
  return (
    <Group transform={[{ translateX: x }, { translateY: -6 }]}>
      <Circle cx={0} cy={0} r={10.5} color="#17252A" />
      <Group transform={spin}>
        <Path path={spoke} style="stroke" strokeWidth={1.6} color="#2B7A78" strokeCap="round" />
      </Group>
    </Group>
  );
}

function Sky({ width, height, time, options }) {
  const sun = useDerivedValue(() => {
    const S = height * options.top;
    const r = options.sunR != null ? options.sunR : Math.max(13, Math.min(42, S * 0.11));
    return {
      x: width * options.sunX,
      y: Math.max(r * 1.6, S * options.sunY),
      r,
    };
  });
  const center = useDerivedValue(() => ({ x: sun.value.x, y: sun.value.y }));
  const glow = useDerivedValue(() => sun.value.r * (options.night ? 3.4 : 2.7 + 0.25 * Math.sin(time.value * 1.4)));
  const innerGlow = useDerivedValue(() => sun.value.r * (options.night ? 0.6 : 0.8));
  const sunRadius = useDerivedValue(() => sun.value.r);
  const rayWidth = Math.max(2, (options.sunR != null ? options.sunR : Math.max(13, Math.min(42, height * options.top * 0.11))) * 0.11);

  if (height * options.top < 20) return null;

  const glowColors = options.night
    ? ['rgba(222,242,241,0.20)', 'rgba(222,242,241,0)']
    : ['rgba(251,175,93,0.38)', 'rgba(251,175,93,0)'];
  const glowCircle = (
    <Circle c={center} r={glow}>
      <TwoPointConicalGradient start={center} startR={innerGlow} end={center} endR={glow} colors={glowColors} />
    </Circle>
  );

  return (
    <>
      {options.night ? (
        <>
          {Array.from({ length: STAR_COUNT }, (_, index) => (
            <Star key={index} index={index} width={width} height={height} time={time} sun={sun} options={options} />
          ))}
          <Meteor width={width} height={height} time={time} options={options} />
          <Moon sun={sun} width={width} height={height} />
          {glowCircle}
        </>
      ) : (
        <>
          {glowCircle}
          {Array.from({ length: 12 }, (_, index) => (
            <Ray key={index} index={index} sun={sun} time={time} width={rayWidth} />
          ))}
          <Circle c={center} r={sunRadius} color="#FBAF5D" />
          <SunHighlight sun={sun} />
          <SunCloud sun={sun} time={time} />
          {Array.from({ length: CLOUD_COUNT }, (_, index) => (
            <HorizonCloud key={index} index={index} width={width} height={height} time={time} options={options} />
          ))}
        </>
      )}
    </>
  );
}

function Ray({ index, sun, time, width }) {
  const path = useDerivedValue(() => {
    const { x, y, r } = sun.value;
    const a = (index / 12) * Math.PI * 2 + time.value * 0.18;
    const l0 = r * 1.32;
    const l1 = r * (index % 2 ? 1.58 : 1.75);
    const p = Skia.Path.Make();
    p.moveTo(x + Math.cos(a) * l0, y + Math.sin(a) * l0);
    p.lineTo(x + Math.cos(a) * l1, y + Math.sin(a) * l1);
    return p;
  });
  return <Path path={path} style="stroke" strokeWidth={width} strokeCap="round" color="rgba(251,175,93,0.55)" />;
}

function SunHighlight({ sun }) {
  const c = useDerivedValue(() => ({
    x: sun.value.x - sun.value.r * 0.28,
    y: sun.value.y - sun.value.r * 0.3,
  }));
  const r = useDerivedValue(() => sun.value.r * 0.42);
  return <Circle c={c} r={r} color="rgba(254,255,255,0.28)" />;
}

function SunCloud({ sun, time }) {
  const path = useDerivedValue(() => {
    const { x, y, r } = sun.value;
    return puffPath(x - r * 0.15 + Math.sin(time.value * 0.32) * r * 0.2, y + r * 0.62, r * 0.62);
  });
  const start = useDerivedValue(() => {
    const { y, r } = sun.value;
    const s = r * 0.62;
    return vec(0, y + r * 0.62 - s * 1.2);
  });
  const end = useDerivedValue(() => {
    const { y, r } = sun.value;
    const s = r * 0.62;
    return vec(0, y + r * 0.62 + s * 0.05 + s * 0.95);
  });
  return (
    <Path path={path} opacity={0.96}>
      <LinearGradient start={start} end={end} colors={['#FEFFFF', '#FEFFFF', '#E6F5F4']} positions={[0, 0.62, 1]} />
    </Path>
  );
}

function HorizonCloud({ index, width, height, time, options }) {
  const path = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    const cs = Math.max(9, Math.min(30, scene.H * 0.085));
    const n = Math.ceil(width / 210) + 2;
    if (index >= n) return Skia.Path.Make();
    const span = width + cs * 8;
    const x = (((index / n) * span + hsh(index + 20) * 70 - scene.scroll * 0.16) % span + span) % span - cs * 3;
    const y = scene.top - scene.H * 0.035 + hsh(index + 30) * scene.H * 0.05;
    const s = cs * (0.75 + hsh(index + 31) * 0.5);
    return puffPath(x, y, s);
  });
  const opacity = useDerivedValue(() => {
    const scene = sceneAt(width, height, time.value, options);
    const cs = Math.max(9, Math.min(30, scene.H * 0.085));
    const n = Math.ceil(width / 210) + 2;
    if (index >= n) return 0;
    const span = width + cs * 8;
    const x = (((index / n) * span + hsh(index + 20) * 70 - scene.scroll * 0.16) % span + span) % span - cs * 3;
    let a = 0.95;
    if (options.clear) {
      const fx = x / width;
      a *= Math.min(1, Math.max(0, (options.clear[0] - fx) / 0.07, (fx - options.clear[1]) / 0.07));
    }
    return a;
  });
  const start = useDerivedValue(() => vec(0, height * options.top * 0.35));
  const end = useDerivedValue(() => vec(0, height * options.top * 0.95));
  return (
    <Path path={path} opacity={opacity}>
      <LinearGradient start={start} end={end} colors={['#FEFFFF', '#FEFFFF', '#E6F5F4']} positions={[0, 0.62, 1]} />
    </Path>
  );
}

function Star({ index, width, height, time, sun, options }) {
  const spot = useDerivedValue(() => {
    const S = height * options.top;
    const n = Math.round(Math.max(14, Math.min(STAR_COUNT, (width * S) / 2400)));
    if (index >= n) return { x: -20, y: -20, r: 0, a: 0 };
    const x = hsh(index) * width;
    const y = 4 + hsh(index + 3) * (S * 0.95 - 4);
    const sz = 0.6 + hsh(index + 5) * 1.25;
    const tw = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(time.value * (0.7 + hsh(index + 9) * 2.4) + index * 1.7));
    const hide = Math.hypot(x - sun.value.x, y - sun.value.y) < sun.value.r * 2.4;
    return { x, y, r: sz, a: hide ? 0 : tw };
  });
  const c = useDerivedValue(() => ({ x: spot.value.x, y: spot.value.y }));
  const r = useDerivedValue(() => spot.value.r);
  const opacity = useDerivedValue(() => spot.value.a);
  const cross = useDerivedValue(() => {
    const path = Skia.Path.Make();
    if (spot.value.r <= 1.6 || spot.value.a <= 0) return path;
    const { x, y, r: sz } = spot.value;
    path.moveTo(x - sz * 2.4, y);
    path.lineTo(x + sz * 2.4, y);
    path.moveTo(x, y - sz * 2.4);
    path.lineTo(x, y + sz * 2.4);
    return path;
  });
  const crossOpacity = useDerivedValue(() => (spot.value.r > 1.6 ? spot.value.a * 0.5 : 0));
  return (
    <>
      <Circle c={c} r={r} opacity={opacity} color={index % 11 === 0 ? '#FBAF5D' : '#FEFFFF'} />
      <Path path={cross} style="stroke" strokeWidth={0.8} strokeCap="round" opacity={crossOpacity} color={index % 11 === 0 ? '#FBAF5D' : '#FEFFFF'} />
    </>
  );
}

function Meteor({ width, height, time, options }) {
  const path = useDerivedValue(() => {
    const p = Skia.Path.Make();
    const cycle = 8;
    const k = Math.floor(time.value / cycle);
    const u = (time.value % cycle) / 1.2;
    if (u >= 1) return p;
    const S = height * options.top;
    const x0 = width * (0.12 + 0.45 * hsh(k + 40));
    const y0 = S * (0.1 + 0.25 * hsh(k + 41));
    const L = Math.min(width, S) * 0.5;
    const hx = x0 + u * L;
    const hy = y0 + u * L * 0.38;
    const tl = L * 0.35;
    p.moveTo(hx - tl, hy - tl * 0.38);
    p.lineTo(hx, hy);
    return p;
  });
  const opacity = useDerivedValue(() => {
    const u = (time.value % 8) / 1.2;
    return u < 1 ? 0.9 * Math.sin(u * Math.PI) : 0;
  });
  return <Path path={path} style="stroke" strokeWidth={1.6} strokeCap="round" opacity={opacity} color="#FEFFFF" />;
}

function Moon({ sun, width, height }) {
  const clip = useDerivedValue(() => {
    const path = Skia.Path.Make();
    const { x, y, r } = sun.value;
    path.addRect(Skia.XYWHRect(-10, -10, width + 20, height + 20));
    path.addCircle(x + r * 0.52, y - r * 0.34, r * 0.88);
    path.setFillType(EVEN_ODD);
    return path;
  });
  const disc = useDerivedValue(() => {
    const path = Skia.Path.Make();
    path.addCircle(sun.value.x, sun.value.y, sun.value.r);
    return path;
  });
  return (
    <Group clip={clip}>
      <Path path={disc} color="#DEF2F1" />
      <Crater sun={sun} dx={-0.5} dy={0.25} rr={0.16} />
      <Crater sun={sun} dx={-0.15} dy={0.62} rr={0.11} />
      <Crater sun={sun} dx={-0.66} dy={-0.12} rr={0.09} />
    </Group>
  );
}

function Crater({ sun, dx, dy, rr }) {
  const c = useDerivedValue(() => ({ x: sun.value.x + dx * sun.value.r, y: sun.value.y + dy * sun.value.r }));
  const r = useDerivedValue(() => rr * sun.value.r);
  return <Circle c={c} r={r} color="rgba(43,122,120,0.16)" />;
}
