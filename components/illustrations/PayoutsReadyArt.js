import { useAnimatedProps } from 'react-native-reanimated';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedG,
  DEEP,
  INK,
  SceneFrame,
  TEAL,
  WHITE,
  YELLOW,
  useStageClocks,
} from './sceneParts';
import { arcTable, pointAlong, popAt, useSceneClock } from './sceneMotion';

const LOOP = 5000;
const COIN_ARC = arcTable({ x: 100, y: 100 }, { x: 120, y: 40 }, { x: 180, y: 30 }, { x: 212, y: 80 });
const SPARKS = [
  { x: 26, y: 40, s: 0.9, color: YELLOW, phase: 0 },
  { x: 150, y: 166, s: 0.6, color: TEAL, phase: 0.4 },
  { x: 140, y: 24, s: 0.55, color: YELLOW, phase: 0.7 },
];

/** Coins hop into the bank and keep looping. The check pops once and stays. */
export default function PayoutsReadyArt() {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const coins = useSceneClock(LOOP, true, reduce);
  const once = useSceneClock(2200, false, reduce);
  const bumpProps = useAnimatedProps(() => {
    if (coins.reduced.value) return { transform: [{ translateX: 212 }, { translateY: 100 }, { scale: 1 }, { translateX: -212 }, { translateY: -100 }] };
    const p = coins.now.value / LOOP;
    const bump = Math.abs(p - 0.28) < 0.02 || Math.abs(p - 0.48) < 0.02;
    const scale = bump ? 1.05 : 1;
    return { transform: [{ translateX: 212 }, { translateY: 100 }, { scale }, { translateX: -212 }, { translateY: -100 }] };
  });
  const badgeProps = useAnimatedProps(() => {
    const pop = popAt(once.now.value, 1200, 600);
    if (once.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });

  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={SPARKS}>
      <Path d="M100 100 C 120 40, 180 30, 212 80" fill="none" stroke={TEAL} strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" opacity={0.45} />
      <G>
        <Rect x="34" y="96" width="88" height="56" rx="12" fill={INK} />
        <Rect x="44" y="108" width="20" height="14" rx="3" fill={YELLOW} />
        <Rect x="44" y="132" width="40" height="5" rx="2.5" fill={WHITE} opacity={0.6} />
        <SvgText x="112" y="122" textAnchor="end" fontFamily={fonts.heavy} fontSize="10" fill={TEAL}>RYR</SvgText>
      </G>
      <AnimatedG animatedProps={bumpProps}>
        <Path d="M160 76 L212 50 L264 76 Z" fill={TEAL} />
        <Rect x="164" y="76" width="96" height="10" fill={DEEP} />
        {[0, 1, 2, 3].map((i) => (
          <Rect key={i} x={170 + i * 22} y="90" width="12" height="44" rx="3" fill={WHITE} />
        ))}
        <Rect x="158" y="134" width="108" height="14" rx="4" fill={DEEP} />
        <Circle cx="212" cy="66" r="5" fill={YELLOW} />
      </AnimatedG>
      <G transform="translate(252 140)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="15" fill={TEAL} stroke={WHITE} strokeWidth={3.5} />
          <Path d="M-6 .5l4 4L6.5-4.5" fill="none" stroke={WHITE} strokeWidth={3.2} strokeLinecap="round" strokeLinejoin="round" />
        </AnimatedG>
      </G>
      {reduce ? null : [600, 1400, 2200].map((delay) => (
        <HopCoin key={delay} delay={delay} clock={coins} />
      ))}
    </SceneFrame>
  );
}

function HopCoin({ delay, clock }) {
  const props = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 0 };
    const p = ((clock.now.value - delay + LOOP) % LOOP) / LOOP;
    if (p < 0.04 || p > 0.3) return { opacity: 0 };
    const u = Math.min(1, (p - 0.04) / 0.22);
    const point = pointAlong(COIN_ARC, u);
    const opacity = p < 0.09 ? (p - 0.04) / 0.05 : 1;
    return { opacity, transform: [{ translateX: point.x }, { translateY: point.y }, { scale: 0.5 + 0.5 * Math.min(1, u * 3) }] };
  });
  return (
    <AnimatedG animatedProps={props}>
      <Circle r="10.5" fill={YELLOW} stroke="#D98B33" strokeWidth={1.6} />
      <Circle r="7" fill="none" stroke="#D98B33" strokeWidth={1} />
    </AnimatedG>
  );
}
