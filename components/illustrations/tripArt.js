import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Ellipse } from 'react-native-svg';
import { palette } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';

export const ART_W = 310;
export const ART_H = 220;

/** Linear playhead from 0 to 1. Reduce Motion holds 1 (the finished frame). */
export function useArtClock(duration, loop = false) {
  const reduce = useReduceMotion();
  const t = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      t.value = 1;
      return undefined;
    }
    t.value = 0;
    const run = withTiming(1, { duration, easing: Easing.linear });
    t.value = loop ? withRepeat(run, -1, false) : run;
    return undefined;
  }, [duration, loop, reduce, t]);

  return { t, reduce };
}

/** Mint glow, dotted orbit and sparkles. Loops stop when Reduce Motion is on. */
export function ArtStage({ children }) {
  const reduce = useReduceMotion();
  const spin = useSharedValue(0);
  const tw = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      spin.value = 0;
      tw.value = 1;
      return undefined;
    }
    spin.value = withRepeat(withTiming(1, { duration: 60000, easing: Easing.linear }), -1, false);
    tw.value = withRepeat(
      withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    return undefined;
  }, [reduce, spin, tw]);

  const orbitStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value * 360}deg` }],
  }));
  const sparkStyle = useAnimatedStyle(() => ({
    opacity: reduce ? 1 : 0.25 + tw.value * 0.75,
    transform: [{ scale: reduce ? 1 : 0.7 + tw.value * 0.3 }],
  }));

  return (
    <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={ART_W} height={ART_H} style={StyleSheet.absoluteFill}>
        <Ellipse cx="155" cy="112" rx="112" ry="96" fill={palette.mint} />
      </Svg>
      <Animated.View style={[styles.orbit, orbitStyle]} pointerEvents="none">
        <Svg width={ART_W} height={ART_H}>
          <Ellipse
            cx="155"
            cy="112"
            rx="132"
            ry="102"
            fill="none"
            stroke={palette.teal}
            strokeOpacity={0.28}
            strokeWidth={1.6}
            strokeDasharray="1.5 8"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.spark, { left: 28, top: 46, backgroundColor: palette.yellow }, sparkStyle]} />
      <Animated.View style={[styles.spark, styles.sparkSmall, { right: 36, top: 40, backgroundColor: palette.teal }, sparkStyle]} />
      <Animated.View style={[styles.spark, styles.sparkSmall, { left: 18, bottom: 48, backgroundColor: palette.teal }, sparkStyle]} />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: ART_W,
    height: ART_H,
  },
  orbit: {
    ...StyleSheet.absoluteFillObject,
  },
  spark: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  sparkSmall: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
});
