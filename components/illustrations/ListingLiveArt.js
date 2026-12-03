import { useAnimatedProps } from 'react-native-reanimated';
import { Circle, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedCircle,
  AnimatedG,
  CarBody,
  ConfettiBurst,
  INK,
  MINT,
  SceneFrame,
  TEAL,
  WHITE,
  Wheels,
  YELLOW,
  useStageClocks,
} from './sceneParts';
import { popAt, useSceneClock } from './sceneMotion';

const SPARKS = [
  { x: 26, y: 40, s: 0.9, color: YELLOW, phase: 0 },
  { x: 258, y: 152, s: 0.6, color: TEAL, phase: 0.4 },
  { x: 244, y: 24, s: 0.55, color: YELLOW, phase: 0.7 },
  { x: 22, y: 160, s: 0.5, color: TEAL, phase: 0.2 },
];

/** Map pops, the pin drops, the listing card slides up, the Live dot keeps blinking. Confetti once. */
export default function ListingLiveArt({ name = '2017 Ford Escape', price = '$58', city = 'Winnipeg' }) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(3200, false, reduce);
  const blink = useSceneClock(1400, true, reduce);
  const pinProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 1, transform: [{ translateY: 0 }] };
    const t = clock.now.value;
    if (t < 500) return { opacity: 0, transform: [{ translateY: -60 }] };
    const u = Math.min(1, (t - 500) / 800);
    const y = u < 0.6 ? -60 + 64 * (u / 0.6) : 4 * (1 - (u - 0.6) / 0.4);
    return { opacity: Math.min(1, (t - 500) / 200), transform: [{ translateY: y }] };
  });
  const ripProps = useAnimatedProps(() => {
    if (clock.reduced.value || blink.reduced.value) return { opacity: 0 };
    if (clock.now.value < 1400) return { opacity: 0 };
    const p = blink.now.value / 1400;
    return { opacity: 0.6 * (1 - p), transform: [{ translateX: 140 }, { translateY: 92 }, { scale: 0.4 + 1.5 * p }, { translateX: -140 }, { translateY: -92 }] };
  });
  const cardProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 1100, 800);
    if (clock.reduced.value) return { opacity: 1, transform: [{ translateY: 0 }] };
    return { opacity: pop.o, transform: [{ translateY: 26 * (1 - pop.o) }] };
  });
  const liveProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 1700, 600);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const dotProps = useAnimatedProps(() => {
    if (blink.reduced.value || clock.reduced.value) return { opacity: 1 };
    if (clock.now.value < 2200) return { opacity: 1 };
    const p = blink.now.value / 1400;
    return { opacity: p < 0.5 ? 1 : 0.3 };
  });
  const wheelProps = useAnimatedProps(() => ({ transform: [{ rotate: '0deg' }] }));

  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={SPARKS}>
      <G>
        <Rect x="44" y="34" width="192" height="104" rx="18" fill={WHITE} />
        <Rect x="44" y="34" width="192" height="104" rx="18" fill="#EAF6F5" />
        <Path d="M44 70 H236 M44 108 H236 M96 34 V138 M176 34 V138" stroke={WHITE} strokeWidth={7} />
        <Path d="M44 124 C 100 96, 150 140, 236 92" stroke={YELLOW} strokeOpacity={0.7} strokeWidth={5} fill="none" />
        <Rect x="108" y="78" width="56" height="22" rx="4" fill={MINT} />
        <Rect x="190" y="44" width="36" height="18" rx="4" fill={MINT} />
      </G>
      <AnimatedCircle cx="140" cy="92" r="20" fill="none" stroke={TEAL} strokeWidth={2} animatedProps={ripProps} />
      <AnimatedG animatedProps={pinProps}>
        <G transform="translate(140 88)">
          <Path d="M0 16s-14-12-14-22a14 14 0 0 1 28 0c0 10-14 22-14 22z" fill={TEAL} stroke={WHITE} strokeWidth={2.5} />
          <Circle cy="-6" r="5" fill={WHITE} />
        </G>
      </AnimatedG>
      <AnimatedG animatedProps={cardProps}>
        <Rect x="52" y="128" width="176" height="56" rx="16" fill={WHITE} />
        <Rect x="62" y="137" width="52" height="38" rx="10" fill={MINT} />
        <G transform="translate(88 167) scale(0.44)">
          <CarBody />
          <Wheels wheelProps={wheelProps} />
        </G>
        <SvgText x="124" y="153" fontFamily={fonts.heavy} fontSize="12" fill={INK}>{name}</SvgText>
        <SvgText x="124" y="169" fontFamily={fonts.bold} fontSize="10.5" fill="#5E7175">{`${price}/day · ${city}`}</SvgText>
      </AnimatedG>
      <G transform="translate(206 130)">
        <AnimatedG animatedProps={liveProps}>
          <Rect x="-22" y="-11" width="44" height="22" rx="11" fill={TEAL} stroke={WHITE} strokeWidth={2.5} />
          <AnimatedCircle cx="-11" cy="0" r="3.2" fill={YELLOW} animatedProps={dotProps} />
          <SvgText x="4" y="4" textAnchor="middle" fontFamily={fonts.heavy} fontSize="10.5" fill={WHITE}>Live</SvgText>
        </AnimatedG>
      </G>
      <ConfettiBurst now={clock.now} reduced={clock.reduced} start={1700} cx={140} cy={70} />
    </SceneFrame>
  );
}
