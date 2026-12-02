import Animated, { useAnimatedProps } from 'react-native-reanimated';
import { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import {
  AnimatedG,
  CarBody,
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

const AnimatedText = Animated.createAnimatedComponent(SvgText);

const LOOP = 5000;
const SPARKS = [
  { x: 26, y: 34, s: 0.9, color: YELLOW, phase: 0 },
  { x: 258, y: 160, s: 0.6, color: TEAL, phase: 0.4 },
  { x: 140, y: 22, s: 0.55, color: YELLOW, phase: 0.7 },
];

/** Beam sweeps the VIN plate, digits light up, the found card and tick pop. 5s loop. */
export default function VinScanArt({
  vin = '1FMCU9GX5HUA12345',
  name = '2017 Ford Escape',
  trim = 'SE · AWD · White',
}) {
  const reduce = useReduceMotion();
  const stage = useStageClocks();
  const clock = useSceneClock(LOOP, true, reduce);
  const beamProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 0 };
    const p = clock.now.value / LOOP;
    if (p < 0.06 || p > 0.4) return { opacity: 0, transform: [{ translateY: p < 0.06 ? -26 : 26 }] };
    const u = Math.min(1, (p - 0.06) / 0.3);
    const opacity = p < 0.1 ? (p - 0.06) / 0.04 : 1;
    return { opacity, transform: [{ translateY: -26 + 52 * u }] };
  });
  const cardProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] };
    const p = clock.now.value / LOOP;
    if (p < 0.4 || p > 0.96) return { opacity: 0, transform: [{ translateY: 14 }, { scale: 0.85 }] };
    const shown = p >= 0.5;
    return { opacity: shown ? 1 : (p - 0.4) / 0.1, transform: [{ translateY: shown ? 0 : 8 }, { scale: shown ? 1 : 0.9 }] };
  });
  const tickProps = useAnimatedProps(() => {
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    const pop = popAt(clock.now.value % LOOP, 2500, 400);
    const hide = (clock.now.value % LOOP) > 4600;
    return { opacity: hide ? 0 : pop.o, transform: [{ scale: pop.s }] };
  });
  const wheelProps = useAnimatedProps(() => ({ transform: [{ rotate: '0deg' }] }));

  return (
    <SceneFrame spin={stage.spin} tw={stage.tw} sparks={SPARKS}>
      <G>
        <Rect x="40" y="56" width="200" height="44" rx="10" fill={INK} />
        <SvgText x="52" y="69" fontFamily={fonts.heavy} fontSize="8" fill={TEAL}>VEHICLE IDENTIFICATION NUMBER</SvgText>
        {vin.split('').map((char, index) => (
          <VinChar key={`${char}-${index}`} char={char} index={index} clock={clock} />
        ))}
        {reduce ? null : (
          <AnimatedG animatedProps={beamProps}>
            <Rect x="40" y="70" width="200" height="16" fill={YELLOW} opacity={0.18} />
            <Rect x="40" y="76" width="200" height="4" fill={YELLOW} opacity={0.9} />
          </AnimatedG>
        )}
        <Path d="M32 60v-10h10" fill="none" stroke={YELLOW} strokeWidth={3} strokeLinecap="round" />
        <Path d="M238 50h10v10" fill="none" stroke={YELLOW} strokeWidth={3} strokeLinecap="round" />
        <Path d="M248 96v10h-10" fill="none" stroke={YELLOW} strokeWidth={3} strokeLinecap="round" />
        <Path d="M42 106h-10v-10" fill="none" stroke={YELLOW} strokeWidth={3} strokeLinecap="round" />
      </G>
      <G transform="translate(140 147)">
        <AnimatedG animatedProps={cardProps}>
          <G transform="translate(-80 -29)">
            <Rect width="160" height="58" rx="16" fill={WHITE} />
            <Rect x="10" y="10" width="50" height="38" rx="10" fill={MINT} />
            <G transform="translate(35 40) scale(0.42)">
              <CarBody />
              <Wheels wheelProps={wheelProps} />
            </G>
            <SvgText x="70" y="26" fontFamily={fonts.heavy} fontSize="12" fill={INK}>{name}</SvgText>
            <SvgText x="70" y="42" fontFamily={fonts.bold} fontSize="10" fill="#5E7175">{trim}</SvgText>
          </G>
        </AnimatedG>
      </G>
      <G transform="translate(214 122)">
        <AnimatedG animatedProps={tickProps}>
          <Rect x="-13" y="-13" width="26" height="26" rx="13" fill={TEAL} stroke={WHITE} strokeWidth={3.5} />
          <Path d="M-5.5 .5l3.8 3.8L6-4" fill="none" stroke={WHITE} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        </AnimatedG>
      </G>
    </SceneFrame>
  );
}

function VinChar({ char, index, clock }) {
  const props = useAnimatedProps(() => {
    if (clock.reduced.value) return { fill: WHITE };
    const delay = 600 + index * 70;
    const p = ((clock.now.value - delay + LOOP) % LOOP) / LOOP;
    const lit = p >= 0.14 && p < 0.9;
    return { fill: lit ? WHITE : '#5E7175' };
  });
  return (
    <AnimatedText
      x={52 + index * 10.2}
      y="83"
      fontFamily={fonts.bold}
      fontSize="12"
      fill="#5E7175"
      animatedProps={props}
    >
      {char}
    </AnimatedText>
  );
}
