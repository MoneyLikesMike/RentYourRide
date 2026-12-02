import { useAnimatedProps } from 'react-native-reanimated';
import { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedCircle,
  AnimatedEllipse,
  AnimatedG,
  AnimatedPath,
  AnimatedRect,
  CarBody,
  CheckMark,
  ConfettiBurst,
  DEEP,
  HostFace,
  INK,
  MINT,
  SceneFrame,
  TEAL,
  WHITE,
  Wheels,
  YELLOW,
  useStageClocks,
} from './sceneParts';
import { arcTable, ease, pointAlong, popAt, useSceneClock } from './sceneMotion';

const KEY_PATH = arcTable({ x: 210, y: 136 }, { x: 214, y: 100 }, { x: 226, y: 80 }, { x: 240, y: 70 });
const SPARKS = [
  { x: 40, y: 52, s: 1, color: YELLOW, phase: 0 },
  { x: 150, y: 34, s: 0.6, color: TEAL, phase: 0.4 },
  { x: 268, y: 150, s: 0.5, color: YELLOW, phase: 0.7 },
  { x: 20, y: 104, s: 0.5, color: TEAL, phase: 0.2 },
];

/** Route draws on, the car drives in and parks, keys fly to the host, check pops, confetti once. About 3.6s. */
export default function TripCompleteArt({ km = '438 km' }) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(5400, false, reduce);

  const routeProps = useAnimatedProps(() => ({
    strokeDashoffset: 300 * (1 - ease(clock.now.value, 300, 1300, 0.65, 0, 0.35, 1)),
  }));
  const bayProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 200, 600);
    return { opacity: pop.o, transform: [{ translateX: 202 }, { translateY: 152 }, { scale: pop.s }, { translateX: -202 }, { translateY: -152 }] };
  });
  const driveProps = useAnimatedProps(() => {
    const t = clock.now.value;
    const u = ease(t, 450, 1300, 0.2, 0.75, 0.25, 1);
    let x = -130 + 130 * u;
    const local = t < 450 ? 0 : Math.min(1, (t - 450) / 1300);
    if (local >= 0.84) x = 3 * (1 - (local - 0.84) / 0.16);
    else if (local > 0.12) x = -130 + ((3 - -130) * (local - 0.12)) / 0.72;
    const opacity = local <= 0 ? 0 : local < 0.12 ? local / 0.12 : 1;
    return { opacity: clock.reduced.value ? 1 : opacity, transform: [{ translateX: clock.reduced.value ? 0 : x }] };
  });
  const wheelProps = useAnimatedProps(() => ({
    transform: [{ rotate: `${clock.reduced.value ? 0 : -1000 + 1000 * ease(clock.now.value, 450, 1300, 0.2, 0.75, 0.25, 1)}deg` }],
  }));
  const bodyProps = useAnimatedProps(() => {
    const t = clock.now.value;
    if (clock.reduced.value || t < 1750 || t > 2250) return { transform: [{ translateY: 0 }, { rotate: '0deg' }] };
    const u = (t - 1750) / 500;
    const k = u < 0.4 ? u / 0.4 : 1 - (u - 0.4) / 0.6;
    return { transform: [{ translateY: 1.6 * k }, { rotate: `${-0.8 * k}deg` }] };
  });
  const brakeProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 0 };
    const t = clock.now.value;
    if (t < 1550 || t > 2450) return { opacity: 0 };
    const u = (t - 1550) / 900;
    let o = 0;
    if (u < 0.2) o = u / 0.2;
    else if (u < 0.6) o = 1;
    else o = 1 - (u - 0.6) / 0.4;
    return { opacity: o };
  });
  const lampProps = useAnimatedProps(() => {
    if (clock.reduced.value || clock.now.value < 3400) return { opacity: 0.35 };
    const u = ((clock.now.value - 3400) % 2800) / 2800;
    return { opacity: 0.6 - 0.25 * Math.cos(u * Math.PI * 2) };
  });
  const chipProps = useAnimatedProps(() => {
    if (clock.reduced.value || clock.now.value >= 2100) return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
    if (clock.now.value < 1500) return { opacity: 0, transform: [{ translateY: 6 }, { scale: 0.7 }] };
    const y = ease(clock.now.value, 1500, 600, 0.34, 1.56, 0.64, 1);
    return { opacity: Math.min(1, y), transform: [{ translateY: 6 * (1 - y) }, { scale: 0.7 + 0.3 * y }] };
  });
  const hostProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 350, 700);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const bumpProps = useAnimatedProps(() => {
    const t = clock.now.value;
    if (clock.reduced.value || t < 2950 || t > 3450) return { transform: [{ scale: 1 }] };
    const u = (t - 2950) / 500;
    const y = ease(t, 2950, 500, 0.34, 1.56, 0.64, 1);
    const scale = u < 0.45 ? 1 + 0.12 * (y || u / 0.45) : 1.12 - 0.12 * ((u - 0.45) / 0.55);
    return { transform: [{ scale }] };
  });
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 3050, 600);
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const tickProps = useAnimatedProps(() => ({
    strokeDashoffset: clock.reduced.value ? 0 : 24 * (1 - ease(clock.now.value, 3350, 400, 0.65, 0, 0.35, 1)),
  }));
  const keyProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 0 };
    const t = clock.now.value;
    if (t < 2050 || t > 3050) return { opacity: 0, transform: [{ translateX: 210 }, { translateY: 136 }, { scale: 0.6 }] };
    const u = ease(t, 2050, 1000, 0.45, 0.05, 0.35, 1);
    const local = (t - 2050) / 1000;
    const pt = pointAlong(KEY_PATH, u);
    let o = 1;
    let s = 1;
    if (local < 0.15) {
      o = local / 0.15;
      s = 0.6 + 0.4 * o;
    } else if (local > 0.85) o = 1 - (local - 0.85) / 0.15;
    return { opacity: o, transform: [{ translateX: pt.x }, { translateY: pt.y }, { scale: s }] };
  });

  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={SPARKS}>
      <AnimatedPath d="M28 150 C 60 100, 96 150, 128 118 S 186 96, 200 128" fill="none" stroke={TEAL} strokeOpacity={0.35} strokeWidth={3} strokeLinecap="round" strokeDasharray="300" animatedProps={routeProps} />
      <Circle cx="28" cy="150" r="5" fill={WHITE} stroke={TEAL} strokeWidth={2.5} />
      <AnimatedG animatedProps={bayProps}>
        <Rect x="150" y="128" width="104" height="48" rx="10" fill={WHITE} opacity={0.7} />
        <Rect x="150" y="128" width="104" height="48" rx="10" fill="none" stroke={TEAL} strokeWidth={2.2} strokeDasharray="6 5" />
        <G transform="translate(240 118)">
          <Path d="M0 14s-10-8.5-10-16a10 10 0 0 1 20 0c0 7.5-10 16-10 16z" fill={TEAL} />
          <Circle cy="-2" r="3.6" fill={WHITE} />
        </G>
      </AnimatedG>
      <G transform="translate(108 70)">
        <AnimatedG animatedProps={chipProps}>
          <Rect x="-34" y="-13" width="68" height="26" rx="13" fill={WHITE} />
          <SvgText x="0" y="5" textAnchor="middle" fontFamily={fonts.heavy} fontSize="13" fill={INK}>{km}</SvgText>
        </AnimatedG>
      </G>
      <G transform="translate(244 52)">
        <AnimatedG animatedProps={hostProps}>
          <AnimatedG animatedProps={bumpProps}>
            <Circle r="22" fill={WHITE} />
            <HostFace />
          </AnimatedG>
        </AnimatedG>
      </G>
      <Ellipse cx="202" cy="167" rx="46" ry="5" fill={INK} opacity={0.12} />
      <AnimatedG animatedProps={driveProps}>
        <G transform="translate(202 168) scale(1.05)">
          <AnimatedG animatedProps={bodyProps}>
            <CarBody lampProps={lampProps} brakeProps={brakeProps} />
          </AnimatedG>
          <Wheels wheelProps={wheelProps} />
        </G>
      </AnimatedG>
      <G transform="translate(260 74)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="14" fill={TEAL} stroke={WHITE} strokeWidth={3.5} />
          <CheckMark tickProps={tickProps} />
        </AnimatedG>
      </G>
      <AnimatedG animatedProps={keyProps}>
        <Circle r="6" fill={YELLOW} stroke={INK} strokeWidth={1.4} />
        <Circle r="2" fill={WHITE} />
        <Path d="M5.5 0h8.5M11 0v3.2M8.5 0v2.4" stroke={INK} strokeWidth={2} strokeLinecap="round" />
      </AnimatedG>
      <ConfettiBurst now={clock.now} reduced={clock.reduced} start={3050} cx={244} cy={60} />
    </SceneFrame>
  );
}
