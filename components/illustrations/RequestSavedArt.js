import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { palette } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';

const LOOP_MS = 5600;

/**
 * Licence scan, then a check, then a paper plane to the host.
 * 5.6 second loop. Reduce Motion holds the approved check and the host's dot.
 */
export default function RequestSavedArt() {
  const reduce = useReduceMotion();
  const t = useSharedValue(reduce ? 1 : 0);

  useEffect(() => {
    if (reduce) {
      t.value = 1;
      return undefined;
    }
    t.value = 0;
    t.value = withRepeat(withTiming(1, { duration: LOOP_MS, easing: Easing.linear }), -1, false);
    return undefined;
  }, [reduce, t]);

  const beamStyle = useAnimatedStyle(() => {
    if (reduce) return { opacity: 0 };
    const p = t.value;
    const show = p >= 0.06 && p < 0.42;
    const u = Math.min(1, Math.max(0, (p - 0.06) / 0.3));
    return { opacity: show ? 1 : 0, transform: [{ translateY: u * 58 }] };
  });
  const clockStyle = useAnimatedStyle(() => ({
    opacity: reduce || t.value >= 0.46 ? 0 : 1,
    transform: [{ scale: reduce || t.value >= 0.46 ? 0.4 : 1 }],
  }));
  const checkStyle = useAnimatedStyle(() => ({
    opacity: reduce || t.value >= 0.52 ? 1 : 0,
    transform: [{ scale: reduce || t.value >= 0.52 ? 1 : 0.3 }],
  }));
  const planeStyle = useAnimatedStyle(() => {
    if (reduce) return { opacity: 0 };
    const p = t.value;
    const show = p >= 0.54 && p < 0.84;
    const u = Math.min(1, Math.max(0, (p - 0.58) / 0.22));
    const x = (1 - u) * (1 - u) * 168 + 2 * (1 - u) * u * 200 + u * u * 228;
    const y = (1 - u) * (1 - u) * 58 + 2 * (1 - u) * u * 18 + u * u * 36;
    return {
      opacity: show ? 1 : 0,
      transform: [{ translateX: x }, { translateY: y }, { rotate: `${-16 + u * 28}deg` }],
    };
  });
  const hostStyle = useAnimatedStyle(() => {
    const bump = !reduce && t.value > 0.78 && t.value < 0.9;
    return { transform: [{ scale: bump ? 1.1 : 1 }] };
  });
  const dotStyle = useAnimatedStyle(() => ({
    opacity: reduce || t.value >= 0.85 ? 1 : 0,
    transform: [{ scale: reduce || t.value >= 0.85 ? 1 : 0.2 }],
  }));

  return (
    <View style={styles.stage} accessibilityElementsHidden>
      <View style={styles.card}>
        <View style={styles.band} />
        <View style={styles.photo} />
        <View style={styles.lines}>
          <View style={styles.line} />
          <View style={[styles.line, styles.short]} />
        </View>
        <Animated.View style={[styles.beam, beamStyle]} />
      </View>
      <Animated.View style={[styles.badge, styles.clock, clockStyle]}>
        <View style={styles.hand} />
      </Animated.View>
      <Animated.View style={[styles.badge, styles.check, checkStyle]}>
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path
            d="M5 12.5l4.2 4.2L19 7"
            stroke={palette.white}
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.plane, planeStyle]}>
        <Svg width={22} height={22} viewBox="0 0 26 26">
          <Path d="M2 12.5 L23 4 L16 22 L12 14.5 Z" fill={palette.teal} />
          <Path d="M12 14.5 L23 4 L9.5 13.2 Z" fill={palette.deepTeal} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.host, hostStyle]}>
        <View style={styles.hostFace} />
        <Animated.View style={[styles.dot, dotStyle]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    width: 168,
    height: 108,
    borderRadius: 16,
    backgroundColor: palette.white,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(23,37,42,0.08)',
  },
  band: { height: 26, backgroundColor: palette.teal },
  photo: {
    position: 'absolute',
    left: 14,
    top: 40,
    width: 42,
    height: 52,
    borderRadius: 10,
    backgroundColor: palette.mint,
  },
  lines: { position: 'absolute', left: 68, top: 44, gap: 8 },
  line: { width: 78, height: 6, borderRadius: 3, backgroundColor: palette.nightRoad, opacity: 0.7 },
  short: { width: 56, opacity: 0.25 },
  beam: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 26,
    height: 16,
    backgroundColor: 'rgba(58,175,169,0.35)',
    borderBottomWidth: 2,
    borderBottomColor: palette.teal,
  },
  badge: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: palette.white,
    alignItems: 'center',
    justifyContent: 'center',
    right: 78,
    bottom: 28,
  },
  clock: { backgroundColor: palette.yellow },
  hand: { width: 2, height: 10, backgroundColor: palette.nightRoad, borderRadius: 1 },
  check: { backgroundColor: palette.teal },
  plane: { position: 'absolute', left: 0, top: 0 },
  host: {
    position: 'absolute',
    right: 36,
    top: 28,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.mint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostFace: { width: 16, height: 16, borderRadius: 8, backgroundColor: palette.deepTeal },
  dot: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: palette.yellow,
    borderWidth: 2,
    borderColor: palette.white,
  },
});
