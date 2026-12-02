import { useEffect } from 'react';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { palette, useThemeColors } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';

const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const STAR = 'M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z';

function Plate({ tint, ring }) {
  return (
    <>
      <Circle cx="80" cy="80" r="70" fill={tint} />
      <Circle cx="80" cy="80" r="70" fill="none" stroke={ring} strokeOpacity={0.1} strokeWidth={1} />
      <Circle
        cx="80"
        cy="80"
        r="77"
        fill="none"
        stroke={ring}
        strokeOpacity={0.28}
        strokeWidth={1.6}
        strokeDasharray="1.5 8"
        strokeLinecap="round"
      />
      <G transform="translate(22 50)">
        <Path d={STAR} fill={palette.yellow} />
      </G>
      <G transform="translate(138 40) scale(0.7)">
        <Path d={STAR} fill={ring} />
      </G>
      <G transform="translate(142 96) scale(0.55)">
        <Path d={STAR} fill={palette.yellow} />
      </G>
      <G transform="translate(28 118) scale(0.5)">
        <Path d={STAR} fill={ring} />
      </G>
      <Ellipse cx="80" cy="128" rx="30" ry="4.5" fill={palette.nightRoad} opacity={0.1} />
    </>
  );
}

export function ResetLinkSentArt() {
  const reduce = useReduceMotion();
  const rise = useSharedValue(reduce ? 0 : 20);
  const tap = useSharedValue(reduce ? 0 : 0);

  useEffect(() => {
    if (reduce) {
      rise.value = 0;
      tap.value = 0;
      return undefined;
    }
    rise.value = withRepeat(
      withSequence(
        withTiming(20, { duration: 380 }),
        withTiming(0, { duration: 960, easing: Easing.bezier(0.45, 0, 0.2, 1) }),
        withDelay(1900, withTiming(20, { duration: 860 })),
      ),
      -1,
      false,
    );
    tap.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 1900 }),
        withTiming(1, { duration: 280 }),
        withTiming(0, { duration: 700 }),
        withTiming(0, { duration: 1200 }),
      ),
      -1,
      false,
    );
    return undefined;
  }, [reduce, rise, tap]);

  const letterProps = useAnimatedProps(() => ({
    transform: [{ translateY: rise.value }],
  }));
  const tapProps = useAnimatedProps(() => ({
    opacity: tap.value * 0.9,
    r: 9 + tap.value * 8,
  }));

  return (
    <Svg width={168} height={168} viewBox="0 0 160 160">
      <Plate tint={palette.mint} ring={palette.teal} />
      <Rect x="40" y="62" width="80" height="54" rx="11" fill={palette.deepTeal} />
      <AnimatedG animatedProps={letterProps}>
        <Rect x="50" y="44" width="60" height="50" rx="7" fill={palette.white} />
        <Rect x="58" y="53" width="30" height="4" rx="2" fill={palette.mint} />
        <Rect x="58" y="61" width="44" height="4" rx="2" fill={palette.mint} />
        <Rect x="58" y="72" width="44" height="12" rx="6" fill={palette.teal} />
        <Path
          d="M76 78h8m-3-3 3 3-3 3"
          stroke={palette.white}
          strokeWidth={1.8}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {reduce ? null : (
          <AnimatedCircle
            animatedProps={tapProps}
            cx="80"
            cy="78"
            fill="none"
            stroke={palette.yellow}
            strokeWidth={2.5}
          />
        )}
      </AnimatedG>
      <Path d="M40 76 L80 98 L120 76 V105 a11 11 0 0 1 -11 11 H51 a11 11 0 0 1 -11 -11 Z" fill={palette.teal} />
    </Svg>
  );
}

export function ResetLinkExpiredArt() {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const split = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      split.value = 1;
      return undefined;
    }
    split.value = withRepeat(
      withSequence(
        withTiming(0, { duration: 1000 }),
        withTiming(1, { duration: 800, easing: Easing.bezier(0.45, 0, 0.2, 1) }),
        withDelay(1400, withTiming(0, { duration: 800 })),
      ),
      -1,
      false,
    );
    return undefined;
  }, [reduce, split]);

  const leftProps = useAnimatedProps(() => ({
    transform: [{ translateX: -7 * split.value }, { translateY: 5 * split.value }],
  }));
  const rightProps = useAnimatedProps(() => ({
    transform: [{ translateX: 7 * split.value }, { translateY: -5 * split.value }],
  }));

  return (
    <Svg width={168} height={168} viewBox="0 0 160 160">
      <Plate tint={colors.warningTint} ring={palette.yellow} />
      <AnimatedG animatedProps={leftProps}>
        <Rect
          x="39"
          y="75"
          width="50"
          height="30"
          rx="15"
          transform="rotate(-35 64 90)"
          fill="none"
          stroke={palette.deepTeal}
          strokeWidth={10}
        />
      </AnimatedG>
      <AnimatedG animatedProps={rightProps}>
        <Rect
          x="71"
          y="53"
          width="50"
          height="30"
          rx="15"
          transform="rotate(-35 96 68)"
          fill="none"
          stroke={palette.teal}
          strokeWidth={10}
        />
      </AnimatedG>
      <G transform="translate(112 112)">
        <Circle cx="0" cy="0" r="17" fill={palette.yellow} stroke={palette.white} strokeWidth={4} />
        <Circle cx="0" cy="0" r="8" fill="none" stroke={palette.nightRoad} strokeWidth={2.6} />
        <Path d="M0 0V-5.5" stroke={palette.nightRoad} strokeWidth={2.6} strokeLinecap="round" />
        <Path d="M0 0h3.5" stroke={palette.nightRoad} strokeWidth={2.6} strokeLinecap="round" />
      </G>
    </Svg>
  );
}

export function PasswordChangedArt() {
  const reduce = useReduceMotion();
  const shackle = useSharedValue(reduce ? 0 : -11);
  const badge = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      shackle.value = 0;
      badge.value = 1;
      return undefined;
    }
    shackle.value = withDelay(450, withTiming(0, { duration: 450, easing: Easing.bezier(0.5, 0, 0.2, 1.4) }));
    badge.value = withDelay(900, withTiming(1, { duration: 450, easing: Easing.bezier(0.34, 1.56, 0.64, 1) }));
    return undefined;
  }, [badge, reduce, shackle]);

  const shackleProps = useAnimatedProps(() => ({
    transform: [{ translateY: shackle.value }],
  }));
  const badgeProps = useAnimatedProps(() => ({
    opacity: badge.value,
    transform: [{ scale: 0.55 + badge.value * 0.45 }],
  }));

  return (
    <Svg width={168} height={168} viewBox="0 0 160 160">
      <Plate tint={palette.mint} ring={palette.teal} />
      <AnimatedG animatedProps={shackleProps}>
        <Path
          d="M66 78 V64 a14 14 0 0 1 28 0 V78"
          fill="none"
          stroke={palette.deepTeal}
          strokeWidth={9}
          strokeLinecap="round"
        />
      </AnimatedG>
      <Rect x="50" y="74" width="60" height="46" rx="13" fill={palette.teal} />
      <Circle cx="80" cy="94" r="6" fill={palette.deepTeal} />
      <Rect x="77.5" y="96" width="5" height="11" rx="2.5" fill={palette.deepTeal} />
      <AnimatedG animatedProps={badgeProps} origin="112,112">
        <Circle cx="112" cy="112" r="17" fill={palette.teal} stroke={palette.white} strokeWidth={4} />
        <Path
          d="M105 112.5l4.6 4.6L119.5 107"
          fill="none"
          stroke={palette.white}
          strokeWidth={3.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </AnimatedG>
    </Svg>
  );
}
