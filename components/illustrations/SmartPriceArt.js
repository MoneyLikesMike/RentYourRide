import { useAnimatedProps } from 'react-native-reanimated';
import Svg, { G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';
import { AnimatedG, AnimatedRect, DEEP, INK, TEAL, YELLOW } from './sceneParts';
import { popAt, useSceneClock } from './sceneMotion';
import { SCENE_H, SCENE_W } from './SceneSvg';

const BASE = 158;
const TOP = 46;

/**
 * Bars for a real rate source only. Pass nothing and the chart stays hidden.
 * Comparables: Low / Median / High / Rental counter (est.) + You.
 * Provider: Agency A / B / C + You. Never a company name.
 */
export default function SmartPriceArt({
  agencies,
  you,
  chip = '',
}) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const grey = night ? colors.textTertiary : colors.textSecondary;
  const ink = night ? colors.text : DEEP;
  if (!agencies?.length || !Number.isFinite(Number(you))) return null;
  const reduce = useReduceMotion();
  const clock = useSceneClock(3600, false, reduce);
  const breathe = useSceneClock(2600, true, reduce);
  const max = Math.max(...agencies.map((item) => item.price), you) * 1.05;
  const scale = (BASE - TOP) / max;
  const counter = agencies.find((item) => /counter/i.test(item.label));
  const linePrice = counter?.price ?? Math.min(...agencies.map((item) => item.price));
  const lineY = BASE - linePrice * scale;
  const count = agencies.length + 1;
  const barW = count > 4 ? 36 : 44;
  const gap = count > 4 ? 52 : 62;
  const startX = count > 4 ? 16 : 34;
  const lineProps = useAnimatedProps(() => ({
    opacity: clock.reduced.value || clock.now.value >= 2900 ? 1 : clock.now.value < 1900 ? 0 : (clock.now.value - 1900) / 1000,
  }));
  const chipProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 2100, 600);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o, transform: [{ scale: pop.s }] };
  });
  const chipWide = chip.length > 18;
  const chipW = chipWide ? 246 : 140;
  const chipFont = chipWide ? 10 : 12;

  return (
    <Svg width={SCENE_W} height={SCENE_H} viewBox="0 0 300 190">
      <Rect x="8" y="6" width="284" height="178" rx="22" fill={colors.tinted} />
      <Path d={`M24 ${BASE} H276`} stroke={colors.separator} strokeWidth={1.5} />
      {agencies.map((agency, index) => (
        <AgencyBar
          key={agency.label}
          agency={agency}
          index={index}
          x={startX + index * gap}
          width={barW}
          height={agency.price * scale}
          clock={clock}
          fill={grey}
          ink={ink}
        />
      ))}
      <YouBar
        x={startX + agencies.length * gap}
        width={barW}
        height={you * scale}
        price={you}
        clock={clock}
        breathe={breathe}
        ink={ink}
      />
      <AnimatedPathLine x={startX} width={agencies.length * gap + barW} y={lineY} lineProps={lineProps} />
      {chip ? (
        <G transform="translate(150 24)">
          <AnimatedG animatedProps={chipProps}>
            <Rect x={-chipW / 2} y="-13" width={chipW} height="26" rx="13" fill={YELLOW} />
            <SvgText x="0" y="5" textAnchor="middle" fontFamily={fonts.heavy} fontSize={chipFont} fill={INK}>{chip}</SvgText>
          </AnimatedG>
        </G>
      ) : null}
    </Svg>
  );
}

function AgencyBar({ agency, index, x, width, height, clock, fill, ink }) {
  const y = BASE - height;
  const cx = x + width / 2;
  const barProps = useAnimatedProps(() => {
    const grown = clock.reduced.value ? 1 : grow(clock.now.value, 150 + index * 180, 800);
    return { transform: [{ translateY: BASE }, { scaleY: grown }, { translateY: -BASE }] };
  });
  const labelProps = useAnimatedProps(() => {
    const pop = popAt(clock.now.value, 800 + index * 120, 500);
    if (clock.reduced.value) return { opacity: 1, transform: [{ scale: 1 }] };
    return { opacity: pop.o };
  });
  const lines = agency.label.length > 10
    ? (agency.label.includes('(est.)')
      ? ['Rental counter', '(est.)']
      : agency.label.split(/\s+/).slice(0, 2))
    : null;
  return (
    <G>
      <AnimatedRect x={x} y={y} width={width} height={height} rx="10" fill={fill} animatedProps={barProps} />
      <AnimatedG animatedProps={labelProps}>
        <SvgText x={cx} y={y - 6} textAnchor="middle" fontFamily={fonts.heavy} fontSize="12" fill={ink}>{`$${agency.price}`}</SvgText>
      </AnimatedG>
      {lines ? (
        <>
          <SvgText x={cx} y={BASE + 12} textAnchor="middle" fontFamily={fonts.bold} fontSize="8" fill={ink}>{lines[0]}</SvgText>
          <SvgText x={cx} y={BASE + 22} textAnchor="middle" fontFamily={fonts.bold} fontSize="8" fill={ink}>{lines[1]}</SvgText>
        </>
      ) : (
        <SvgText x={cx} y={BASE + 16} textAnchor="middle" fontFamily={fonts.bold} fontSize="10" fill={ink}>{agency.label}</SvgText>
      )}
    </G>
  );
}

function YouBar({ x, width, height, price, clock, breathe, ink }) {
  const y = BASE - height;
  const cx = x + width / 2;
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
      <AnimatedRect x={x} y={y} width={width} height={height} rx="10" fill={TEAL} animatedProps={barProps} />
      <AnimatedG animatedProps={labelProps}>
        <SvgText x={cx} y={y - 8} textAnchor="middle" fontFamily={fonts.heavy} fontSize="15" fill={ink}>{`$${price}`}</SvgText>
      </AnimatedG>
      <SvgText x={cx} y={BASE + 16} textAnchor="middle" fontFamily={fonts.heavy} fontSize="10.5" fill={ink}>You</SvgText>
    </G>
  );
}

function AnimatedPathLine({ x, width, y, lineProps }) {
  return <AnimatedRect x={x} y={y} width={width} height="1.4" fill={DEEP} animatedProps={lineProps} />;
}

function grow(now, delay, duration) {
  'worklet';
  if (now <= delay) return 0;
  if (now >= delay + duration) return 1;
  const u = (now - delay) / duration;
  return u * u * (3 - 2 * u);
}
