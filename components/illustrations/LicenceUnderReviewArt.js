import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { useReduceMotion } from '../ui/useRiseIn';

const AnimatedG = Animated.createAnimatedComponent(G);
const AnimatedRect = Animated.createAnimatedComponent(Rect);
const SCAN_MS = 2600;
const HAND_MS = 2400;

function lineOpacity(progress, delay) {
  'worklet';
  const shifted = (progress - delay / 2.6 + 1) % 1;
  if (shifted < 0.2) return 0.25;
  if (shifted < 0.45) return 0.25 + ((shifted - 0.2) / 0.25) * 0.5;
  if (shifted < 0.7) return 0.75;
  return 0.75 - ((shifted - 0.7) / 0.3) * 0.5;
}

/**
 * Licence card, scan beam, and clock from the redesign illustration.
 * Reduce Motion holds a still frame with the beam hidden.
 * `approved` replaces the clock with a teal check.
 */
export default function LicenceUnderReviewArt({ approved = false }) {
  const reduce = useReduceMotion();
  const scan = useSharedValue(reduce ? 0.45 : 0);
  const hand = useSharedValue(0);
  const bob = useSharedValue(0);
  const sparkle = useSharedValue(reduce ? 1 : 0.25);

  useEffect(() => {
    if (reduce || approved) {
      scan.value = 0.45;
      hand.value = 0;
      bob.value = 0;
      sparkle.value = 1;
      return undefined;
    }
    scan.value = withRepeat(withTiming(1, { duration: SCAN_MS, easing: Easing.inOut(Easing.quad) }), -1, false);
    hand.value = withRepeat(withTiming(1, { duration: HAND_MS, easing: Easing.linear }), -1, false);
    bob.value = withRepeat(withTiming(1, { duration: SCAN_MS, easing: Easing.inOut(Easing.sin) }), -1, true);
    sparkle.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, true);
    return undefined;
  }, [approved, bob, hand, reduce, scan, sparkle]);

  const scanProps = useAnimatedProps(() => {
    if (reduce || approved) return { opacity: 0, transform: [{ translateY: 26 }] };
    const p = scan.value;
    const visible = p > 0.1 && p < 0.92;
    return { opacity: visible ? 1 : 0, transform: [{ translateY: p * 58 }] };
  });
  const lineA = useAnimatedProps(() => ({ opacity: reduce || approved ? 0.55 : lineOpacity(scan.value, 0) }));
  const lineB = useAnimatedProps(() => ({ opacity: reduce || approved ? 0.55 : lineOpacity(scan.value, 0.65) }));
  const lineC = useAnimatedProps(() => ({ opacity: reduce || approved ? 0.55 : lineOpacity(scan.value, 0.9) }));
  const handProps = useAnimatedProps(() => ({
    transform: [{ rotate: `${reduce || approved ? 0 : hand.value * 360}deg` }],
  }));
  const bobProps = useAnimatedProps(() => ({
    transform: [{ translateY: reduce || approved ? 0 : -3 * bob.value }],
  }));
  const sparkleProps = useAnimatedProps(() => ({
    opacity: sparkle.value,
    transform: [{ scale: 0.7 + sparkle.value * 0.3 }],
  }));

  return (
    <View style={styles.stage} accessibilityElementsHidden>
      <Svg width={236} height={169} viewBox="0 0 280 200">
        <Defs>
          <LinearGradient id="lrb" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#3AAFA9" stopOpacity="0" />
            <Stop offset="1" stopColor="#3AAFA9" stopOpacity="0.28" />
          </LinearGradient>
          <RadialGradient id="lrg" cx="50%" cy="45%" r="60%">
            <Stop offset="0" stopColor="#FEFFFF" />
            <Stop offset="0.7" stopColor="#DEF2F1" />
            <Stop offset="1" stopColor="#DEF2F1" />
          </RadialGradient>
          <ClipPath id="lrc">
            <Rect x="46" y="84" width="140" height="68" />
          </ClipPath>
        </Defs>
        <Ellipse cx="140" cy="104" rx="100.8" ry="88" fill="url(#lrg)" />
        <Ellipse
          cx="140"
          cy="104"
          rx="117.6"
          ry="98"
          fill="none"
          stroke="#3AAFA9"
          strokeOpacity="0.28"
          strokeWidth="1.6"
          strokeDasharray="1.5 8"
          strokeLinecap="round"
        />
        <G transform="translate(40 56) scale(0.9)">
          <AnimatedPathSparkle animatedProps={sparkleProps} fill="#FBAF5D" />
        </G>
        <G transform="translate(236 150) scale(0.7)">
          <AnimatedPathSparkle animatedProps={sparkleProps} fill="#3AAFA9" />
        </G>
        <G transform="translate(214 40) scale(0.55)">
          <AnimatedPathSparkle animatedProps={sparkleProps} fill="#FBAF5D" />
        </G>
        <G transform="translate(36 150) scale(0.5)">
          <AnimatedPathSparkle animatedProps={sparkleProps} fill="#3AAFA9" />
        </G>
        <G transform="translate(24 -4)">
          <Rect x="46" y="68" width="140" height="90" rx="16" fill="#17252A" opacity="0.06" />
          <Rect x="46" y="62" width="140" height="90" rx="16" fill="#FEFFFF" />
          <Rect x="46" y="62" width="140" height="22" rx="16" fill="#3AAFA9" />
          <Rect x="46" y="74" width="140" height="10" fill="#3AAFA9" />
          <Rect x="58" y="70" width="40" height="5" rx="2.5" fill="#FEFFFF" opacity="0.9" />
          <Circle cx="172" cy="73" r="4" fill="#FBAF5D" />
          <Rect x="58" y="94" width="38" height="46" rx="10" fill="#DEF2F1" />
          <Circle cx="77" cy="111" r="8" fill="#2B7A78" />
          <Path d="M63 138 c2-10 8-14 14-14 s12 4 14 14Z" fill="#2B7A78" />
          <AnimatedRect animatedProps={lineA} x="106" y="98" width="62" height="6" rx="3" fill="#17252A" />
          <AnimatedRect animatedProps={lineB} x="106" y="111" width="48" height="6" rx="3" fill="#17252A" />
          <AnimatedRect animatedProps={lineC} x="106" y="124" width="56" height="6" rx="3" fill="#17252A" />
          <G clipPath="url(#lrc)">
            <AnimatedG animatedProps={scanProps}>
              <Rect x="46" y="84" width="140" height="14" fill="url(#lrb)" />
              <Rect x="46" y="97" width="140" height="2.5" rx="1.25" fill="#3AAFA9" />
            </AnimatedG>
          </G>
          {approved ? (
            <G transform="translate(184 148)">
              <Circle r="22" fill="#3AAFA9" opacity="0.22" />
              <Circle r="17" fill="#3AAFA9" stroke="#FEFFFF" strokeWidth="4" />
              <Path
                d="M-7 1.2l4.2 4.2L8-6"
                stroke="#FEFFFF"
                strokeWidth="2.6"
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </G>
          ) : (
            <G transform="translate(184 148)">
              <AnimatedG animatedProps={bobProps}>
                <Circle r="17" fill="#FBAF5D" stroke="#FEFFFF" strokeWidth="4" />
                <Circle r="9" fill="none" stroke="#17252A" strokeWidth="2.3" />
                <AnimatedG animatedProps={handProps} origin="0, 0">
                  <Path d="M0 0V-6" stroke="#17252A" strokeWidth="2.3" strokeLinecap="round" />
                </AnimatedG>
                <Path d="M0 0h4.2" stroke="#17252A" strokeWidth="2.3" strokeLinecap="round" />
              </AnimatedG>
            </G>
          )}
        </G>
      </Svg>
    </View>
  );
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

function AnimatedPathSparkle({ animatedProps, fill }) {
  return (
    <AnimatedPath
      animatedProps={animatedProps}
      d="M0-6C.8-1.6 1.6-.8 6 0 1.6.8.8 1.6 0 6-.8 1.6-1.6.8-6 0-1.6-.8-.8-1.6 0-6Z"
      fill={fill}
    />
  );
}

const styles = StyleSheet.create({
  stage: { width: 236, height: 169, alignSelf: 'center' },
});
