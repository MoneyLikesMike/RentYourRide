import { useAnimatedProps } from 'react-native-reanimated';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import { AnimatedG, AnimatedRect, DEEP, INK, MINT, TEAL, YELLOW } from './sceneParts';
import { popAt, useSceneClock } from './sceneMotion';
import { SCENE_H, SCENE_W } from './SceneSvg';

const GREY = '#C9D3D4';
const BASE = 158;
const TOP = 46;
const DEFAULT_AGENCIES = [
  { label: 'Agency A', price: 72 },
  { label: 'Agency B', price: 69 },
  { label: 'Agency C', price: 66 },
];

/**
 * Agency bars grow, then your teal bar grows and breathes under the dashed line.
 * Plays once, then the teal bar breathes. `agencies` supplies the labels — never a rental company name.
 */
export default function SmartPriceArt({
  agencies = DEFAULT_AGENCIES,
  you = 59,
  chip = 'Guests save 11–18%',
}) {
  const reduce = useReduceMotion();
  const clock = useSceneClock(3600, false, reduce);
  const breathe = useSceneClock(2600, true, reduce);
  const max = Math.max(...agencies.map((item) => item.price), you) * 1.05;
  const scale = (BASE - TOP) / max;
  const lowest = Math.min(...agencies.map((item) => item.price)) * scale;
  const lineProps = useAnimatedProps(() => ({
    opacity: clock.reduced.value || clock.now.value >= 2900 ? 1 : clock.now.value < 1900 ? 0 : (clock.now.value - 1900) / 1000,
  }));
  const chipProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 2100, 600);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });

  return (
    <Svg width={SCENE_W} height={SCENE_H} viewBox="0 0 300 190">
      <Rect x="8" y="6" width="284" height="178" rx="22" fill={MINT} opacity={0.55} />
      <Path d={`M24 ${BASE} H276`} stroke="#B7C6C7" strokeWidth={1.5} />
      {agencies.map((agency, index) => (
        <AgencyBar
          key={agency.label}
          agency={agency}
          index={index}
          height={agency.price * scale}
          clock={clock}
        />
      ))}
      <YouBar height={you * scale} price={you} clock={clock} breathe={breathe} />
      <AnimatedPathLine y={BASE - lowest} lineProps={lineProps} />
      <G transform="translate(150 24)">
        <AnimatedG animatedProps={chipProps}>
          <Rect x="-70" y="-13" width="140" height="26" rx="13" fill={YELLOW} />
          <SvgText x="0" y="5" textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill={INK}>{chip}</SvgText>
        </AnimatedG>
      </G>
    </Svg>
  );
}

function AgencyBar({ agency, index, height, clock }) {
  const x = 34 + index * 62;
  const y = BASE - height;
  const barProps = useAnimatedProps(() => {
    const grown = clock.reduced.value ? 1 : grow(clock.now.value, 150 + index * 180, 800);
    return { transform: [{ translateY: BASE }, { scaleY: grown }, { translateY: -BASE }] };
  });
  const labelProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 800 + index * 120, 500);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o };
  });
  return (
    <G>
      <AnimatedRect x={x} y={y} width="44" height={height} rx="10" fill={GREY} animatedProps={barProps} />
      <AnimatedG animatedProps={labelProps}>
        <SvgText x={x + 22} y={y - 6} textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill="#5E7175">{`$${agency.price}`}</SvgText>
      </AnimatedG>
      <SvgText x={x + 22} y={BASE + 16} textAnchor="middle" fontFamily={fonts.bold} fontSize="10" fill="#5E7175">{agency.label}</SvgText>
    </G>
  );
}

function YouBar({ height, price, clock, breathe }) {
  const x = 34 + 3 * 62;
  const y = BASE - height;
  const barProps = useAnimatedProps(() => {
    const grown = clock.reduced.value ? 1 : grow(clock.now.value, 1100, 900);
    const breath = clock.reduced.value || clock.now.value < 2400
      ? 1
      : 1 + 0.04 * Math.sin((breathe.now.value / 2600) * Math.PI);
    return { transform: [{ translateY: BASE }, { scaleY: grown * breath }, { translateY: -BASE }] };
  });
  const labelProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 1700, 500);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o };
  });
  return (
    <G>
      <AnimatedRect x={x} y={y} width="44" height={height} rx="10" fill={TEAL} animatedProps={barProps} />
      <AnimatedG animatedProps={labelProps}>
        <SvgText x={x + 22} y={y - 8} textAnchor="middle" fontFamily={fonts.display} fontSize="15" fill={DEEP}>{`$${price}`}</SvgText>
      </AnimatedG>
      <SvgText x={x + 22} y={BASE + 16} textAnchor="middle" fontFamily={fonts.heavy} fontSize="10.5" fill={DEEP}>You</SvgText>
    </G>
  );
}

function AnimatedPathLine({ y, lineProps }) {
  return <AnimatedRect x="30" y={y} width="184" height="1.4" fill={DEEP} animatedProps={lineProps} />;
}

function grow(now, delay, duration) {
  'worklet';
  if (now <= delay) return 0;
  if (now >= delay + duration) return 1;
  const u = (now - delay) / duration;
  return u * u * (3 - 2 * u);
}
