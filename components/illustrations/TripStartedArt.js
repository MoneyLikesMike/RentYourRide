import { useEffect } from 'react';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import { useReduceMotion } from '../ui/useRiseIn';
import { SCENE_H, SCENE_W } from './SceneSvg';

const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedEllipse = Animated.createAnimatedComponent(Ellipse);
const AnimatedPath = Animated.createAnimatedComponent(Path);

const SPARK = 'M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z';

/**
 * Mint stage, dotted orbit, car on the dashed road, swinging keys,
 * two headlight flashes, then the road keeps moving. Reduce Motion
 * holds the finished frame: lights off, check showing, nothing looping.
 */
export default function TripStartedArt() {
  const reduce = useReduceMotion();
  const flash = useSharedValue(0);
  const road = useSharedValue(0);
  const swing = useSharedValue(0);
  const spin = useSharedValue(0);
  const badge = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      flash.value = 0;
      road.value = 0;
      swing.value = 0;
      spin.value = 0;
      badge.value = 1;
      return undefined;
    }
    flash.value = withDelay(800, withTiming(1, { duration: 1200, easing: Easing.linear }));
    badge.value = withDelay(1600, withTiming(1, { duration: 600, easing: Easing.out(Easing.back(1.6)) }));
    road.value = withDelay(
      2000,
      withRepeat(withTiming(1, { duration: 900, easing: Easing.linear }), -1, false),
    );
    swing.value = withDelay(
      600,
      withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    spin.value = withRepeat(withTiming(1, { duration: 60000, easing: Easing.linear }), -1, false);
    return undefined;
  }, [badge, flash, reduce, road, spin, swing]);

  const orbitProps = useAnimatedProps(() => ({
    transform: [{ translateX: 140 }, { translateY: 104 }, { rotate: `${spin.value * 360}deg` }, { translateX: -140 }, { translateY: -104 }],
  }));
  const flashProps = useAnimatedProps(() => {
    const p = flash.value;
    const on = (p > 0.15 && p < 0.35) || (p > 0.55 && p < 0.75);
    return { opacity: reduce ? 0 : on ? 0.9 : 0 };
  });
  const roadProps = useAnimatedProps(() => ({
    strokeDashoffset: reduce ? 0 : -38 * road.value,
  }));
  const bobProps = useAnimatedProps(() => ({
    transform: [{ translateY: reduce ? 0 : -1.2 * Math.sin(road.value * Math.PI * 2) }],
  }));
  const wheelProps = useAnimatedProps(() => ({
    transform: [{ rotate: `${reduce ? 0 : road.value * 360}deg` }],
  }));
  const keyProps = useAnimatedProps(() => ({
    transform: [{ rotate: `${reduce ? 0 : 14 - swing.value * 28}deg` }],
  }));
  const badgeProps = useAnimatedProps(() => ({
    opacity: badge.value,
    transform: [{ scale: 0.55 + 0.45 * badge.value }],
  }));

  return (
    <Svg width={SCENE_W} height={SCENE_H} viewBox="0 0 280 200">
      <Ellipse cx="140" cy="104" rx="100.8" ry="88" fill="#DEF2F1" />
      <AnimatedG animatedProps={orbitProps}>
        <Ellipse
          cx="140"
          cy="104"
          rx="117.6"
          ry="98"
          fill="none"
          stroke="#3AAFA9"
          strokeOpacity={0.28}
          strokeWidth={1.6}
          strokeDasharray="1.5 8"
          strokeLinecap="round"
        />
      </AnimatedG>
      <Path d={SPARK} fill="#FBAF5D" transform="translate(44 58)" />
      <Path d={SPARK} fill="#3AAFA9" transform="translate(246 44) scale(0.7)" />
      <Path d={SPARK} fill="#FBAF5D" transform="translate(70 130) scale(0.5)" />
      <Path d={SPARK} fill="#3AAFA9" transform="translate(250 128) scale(0.5)" />
      <AnimatedPath
        d="M64 176 H216"
        stroke="#3AAFA9"
        strokeWidth={3}
        strokeLinecap="round"
        strokeDasharray="20 18"
        animatedProps={roadProps}
      />
      <AnimatedEllipse cx="196" cy="150" rx="22" ry="8" fill="#FBAF5D" animatedProps={flashProps} />
      <Ellipse cx="140" cy="167" rx="58" ry="6" fill="#17252A" opacity={0.12} />
      <G transform="translate(140 168) scale(1.35)">
        <AnimatedG animatedProps={bobProps}>
          <Path d="M-40 -6 C-41 -13 -38 -16 -30 -18 L-17 -21 C-11 -27 -3 -30 8 -30 C19 -30 26 -24 31 -18 L38 -16 C42 -15 43 -11 42 -6 Z" fill="#3AAFA9" />
          <Path d="M-40 -6 C-41 -10 -40 -12 -36 -13 L42 -13 C43 -10 43 -8 42 -6Z" fill="#2B7A78" opacity={0.35} />
          <Path d="M-13 -20 C-8 -25 -2 -27 6 -27 L6 -19 Z" fill="#DEF2F1" />
          <Path d="M10 -27 C18 -27 22 -24 26 -19 L10 -19 Z" fill="#DEF2F1" />
          <Rect x="36" y="-15" width="5" height="3" rx="1.5" fill="#FBAF5D" />
          <G transform="translate(-24 -5)">
            <Circle r="9" fill="#17252A" />
            <AnimatedG animatedProps={wheelProps}>
              <Circle r="4.2" fill="#FEFFFF" />
              <Path d="M0-4.2V4.2M-4.2 0H4.2" stroke="#17252A" strokeWidth={1.2} />
            </AnimatedG>
          </G>
          <G transform="translate(25 -5)">
            <Circle r="9" fill="#17252A" />
            <AnimatedG animatedProps={wheelProps}>
              <Circle r="4.2" fill="#FEFFFF" />
              <Path d="M0-4.2V4.2M-4.2 0H4.2" stroke="#17252A" strokeWidth={1.2} />
            </AnimatedG>
          </G>
        </AnimatedG>
      </G>
      <Circle cx="140" cy="76" r="22" fill="none" stroke="#3AAFA9" strokeWidth={2} opacity={0} />
      <G transform="translate(140 34)">
        <AnimatedG animatedProps={keyProps}>
          <Path d="M0 0 V18" stroke="#2B7A78" strokeWidth={2} />
          <Circle cx="0" cy="22" r="6" fill="none" stroke="#2B7A78" strokeWidth={2.4} />
          <G transform="translate(0 30)">
            <Rect x="-13" y="0" width="26" height="36" rx="10" fill="#17252A" />
            <Circle cx="0" cy="12" r="4.5" fill="#3AAFA9" />
            <Rect x="-6" y="22" width="12" height="4" rx="2" fill="#DEF2F1" opacity={0.6} />
          </G>
          <G transform="translate(18 30) rotate(20)">
            <Circle r="6" fill="#FBAF5D" stroke="#17252A" strokeWidth={1.4} />
            <Path d="M5 0h14M15 0v4M11.5 0v3" stroke="#17252A" strokeWidth={2} strokeLinecap="round" />
          </G>
        </AnimatedG>
      </G>
      <G transform="translate(212 70)">
        <AnimatedG animatedProps={badgeProps}>
          <Circle r="16" fill="#3AAFA9" stroke="#FEFFFF" strokeWidth={4} />
          <Path d="M-7 .5l4.6 4.6L7.5-5" fill="none" stroke="#FEFFFF" strokeWidth={3.6} strokeLinecap="round" strokeLinejoin="round" />
        </AnimatedG>
      </G>
    </Svg>
  );
}
