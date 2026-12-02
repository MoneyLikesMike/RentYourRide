import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Polygon, Rect } from 'react-native-svg';
import { CONFETTI, confettiAt, useSceneClock } from './sceneMotion';
import { useReduceMotion } from '../ui/useRiseIn';
import { SCENE_H, SCENE_W } from './SceneSvg';

export const AnimatedG = Animated.createAnimatedComponent(G);
export const AnimatedPath = Animated.createAnimatedComponent(Path);
export const AnimatedCircle = Animated.createAnimatedComponent(Circle);
export const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
export const AnimatedRect = Animated.createAnimatedComponent(Rect);
export const AnimatedPolygon = Animated.createAnimatedComponent(Polygon);

export const INK = '#17252A';
export const TEAL = '#3AAFA9';
export const DEEP = '#2B7A78';
export const MINT = '#DEF2F1';
export const YELLOW = '#FBAF5D';
export const WHITE = '#FEFFFF';
export const SPARK = 'M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z';

export function useStageClocks() {
  const reduce = useReduceMotion();
  const spin = useSceneClock(60000, true, reduce);
  const tw = useSceneClock(2800, true, reduce);
  return { reduce, spin, tw };
}

export function SceneFrame({ children, spin, tw, sparks }) {
  const orbitProps = useAnimatedProps(() => ({
    transform: [
      { translateX: 140 },
      { translateY: 104 },
      { rotate: `${spin.reduced.value ? 0 : (spin.now.value / 60000) * 360}deg` },
      { translateX: -140 },
      { translateY: -104 },
    ],
  }));
  return (
    <Svg width={SCENE_W} height={SCENE_H} viewBox="0 0 280 200">
      <Ellipse cx="140" cy="104" rx="100.8" ry="88" fill={MINT} />
      <AnimatedG animatedProps={orbitProps}>
        <Ellipse cx="140" cy="104" rx="117.6" ry="98" fill="none" stroke={TEAL} strokeOpacity={0.28} strokeWidth={1.6} strokeDasharray="1.5 8" strokeLinecap="round" />
      </AnimatedG>
      {sparks.map((spark) => (
        <Spark key={`${spark.x}-${spark.y}`} spark={spark} tw={tw} />
      ))}
      {children}
    </Svg>
  );
}

function Spark({ spark, tw }) {
  const props = useAnimatedProps(() => {
    if (tw.reduced.value) return { opacity: 1, transform: [{ translateX: spark.x }, { translateY: spark.y }, { scale: spark.s }] };
    const p = (tw.now.value / 2800 + spark.phase) % 1;
    const wave = p < 0.5 ? p / 0.5 : (1 - p) / 0.5;
    const scale = (0.7 + 0.3 * wave) * spark.s;
    return {
      opacity: 0.25 + 0.75 * wave,
      transform: [{ translateX: spark.x }, { translateY: spark.y }, { scale }],
    };
  });
  return (
    <AnimatedG animatedProps={props}>
      <Path d={SPARK} fill={spark.color} />
    </AnimatedG>
  );
}

export function CarBody({ lampProps, brakeProps }) {
  return (
    <>
      <Path d="M-40 -6 C-41 -13 -38 -16 -30 -18 L-17 -21 C-11 -27 -3 -30 8 -30 C19 -30 26 -24 31 -18 L38 -16 C42 -15 43 -11 42 -6 Z" fill={TEAL} />
      <Path d="M-40 -6 C-41 -10 -40 -12 -36 -13 L42 -13 C43 -10 43 -8 42 -6Z" fill={DEEP} opacity={0.35} />
      <Path d="M-13 -20 C-8 -25 -2 -27 6 -27 L6 -19 Z" fill={MINT} />
      <Path d="M10 -27 C18 -27 22 -24 26 -19 L10 -19 Z" fill={MINT} />
      <Rect x="36" y="-15" width="5" height="3" rx="1.5" fill={YELLOW} />
      {lampProps ? <AnimatedEllipse cx="48" cy="-13.5" rx="8" ry="3" fill={YELLOW} animatedProps={lampProps} /> : <Ellipse cx="48" cy="-13.5" rx="8" ry="3" fill={YELLOW} opacity={0.35} />}
      {brakeProps ? <AnimatedRect x="-41" y="-15" width="4" height="4" rx="1.5" fill="#E8553B" animatedProps={brakeProps} /> : null}
    </>
  );
}

export function Wheels({ wheelProps }) {
  return (
    <>
      <Wheel at={-24} wheelProps={wheelProps} />
      <Wheel at={25} wheelProps={wheelProps} />
    </>
  );
}

function Wheel({ at, wheelProps }) {
  return (
    <G transform={`translate(${at} -5)`}>
      <Circle r="9" fill={INK} />
      <AnimatedG animatedProps={wheelProps}>
        <Circle r="4.2" fill={WHITE} />
        <Path d="M0-4.2V4.2M-4.2 0H4.2" stroke={INK} strokeWidth={1.2} />
      </AnimatedG>
    </G>
  );
}

export function HostFace() {
  return (
    <>
      <Circle r="18" fill={MINT} />
      <Circle cy={-5} r="6.2" fill={DEEP} />
      <Path d="M-11 12 c1.5-7 6-10 11-10 s9.5 3 11 10 a18 18 0 0 1 -22 0Z" fill={DEEP} />
    </>
  );
}

export function CheckMark({ color = WHITE, tickProps }) {
  const d = 'M-6 .5l4 4L6.5-4.5';
  if (!tickProps) {
    return <Path d={d} fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />;
  }
  return <AnimatedPath d={d} fill="none" stroke={color} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="24" animatedProps={tickProps} />;
}

export function ConfettiBurst({ now, reduced, start, cx, cy }) {
  return CONFETTI.map((piece, index) => (
    <ConfettiBit key={index} piece={piece} index={index} now={now} reduced={reduced} start={start} cx={cx} cy={cy} />
  ));
}

function ConfettiBit({ piece, index, now, reduced, start, cx, cy }) {
  const props = useAnimatedProps(() => {
    const bit = confettiAt(now.value, start, piece, reduced.value === 1);
    return {
      opacity: bit.o,
      transform: [
        { translateX: cx + bit.x },
        { translateY: cy + bit.y },
        { rotate: `${bit.r}deg` },
        { scale: bit.s },
      ],
    };
  });
  const shape = piece.kind === 0
    ? <Rect x="-3" y="-5" width="6" height="10" rx="1.6" fill={piece.color} />
    : piece.kind === 1
      ? <Circle r="3.6" fill={piece.color} />
      : <Path d="M0-5 1.4-1.4 5 0 1.4 1.4 0 5-1.4 1.4-5 0-1.4-1.4Z" fill={piece.color} />;
  return <AnimatedG animatedProps={props}>{shape}</AnimatedG>;
}

export function starPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i * 36 * Math.PI) / 180;
    pts.push(`${(cx + rad * Math.sin(a)).toFixed(1)},${(cy - rad * Math.cos(a)).toFixed(1)}`);
  }
  return pts.join(' ');
}
