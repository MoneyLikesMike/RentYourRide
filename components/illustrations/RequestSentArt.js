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

const LOOP_MS = 5000;

/**
 * Guest phone sends a request; a paper plane flies to the host.
 * 5 second loop. Reduce Motion holds the sent button and the host's dot.
 */
export default function RequestSentArt() {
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

  const buttonStyle = useAnimatedStyle(() => {
    const p = t.value;
    const pressed = !reduce && p > 0.1 && p < 0.2;
    const sent = reduce || (p >= 0.24 && p < 0.92);
    return {
      backgroundColor: sent ? palette.deepTeal : palette.yellow,
      transform: [{ scale: pressed ? 0.88 : 1 }],
    };
  });
  const sentStyle = useAnimatedStyle(() => {
    const show = reduce || (t.value >= 0.24 && t.value < 0.92);
    return { opacity: show ? 1 : 0, transform: [{ scale: show ? 1 : 0.6 }] };
  });
  const requestStyle = useAnimatedStyle(() => ({
    opacity: reduce || t.value >= 0.24 ? 0 : 1,
  }));
  const planeStyle = useAnimatedStyle(() => {
    if (reduce) return { opacity: 0 };
    const p = t.value;
    const show = p >= 0.2 && p < 0.53;
    const u = Math.min(1, Math.max(0, (p - 0.2) / 0.28));
    const x = (1 - u) * (1 - u) * 78 + 2 * (1 - u) * u * 130 + u * u * 198;
    const y = (1 - u) * (1 - u) * 108 + 2 * (1 - u) * u * 28 + u * u * 62;
    return { opacity: show ? 1 : 0, transform: [{ translateX: x }, { translateY: y }, { rotate: `${-20 + u * 40}deg` }] };
  });
  const hostStyle = useAnimatedStyle(() => {
    const bump = !reduce && t.value > 0.47 && t.value < 0.6;
    return { transform: [{ scale: bump ? 1.08 : 1 }] };
  });
  const dotStyle = useAnimatedStyle(() => ({
    opacity: reduce || t.value >= 0.48 ? 1 : 0,
    transform: [{ scale: reduce || t.value >= 0.5 ? 1 : 0.2 }],
  }));
  const bubbleStyle = useAnimatedStyle(() => ({
    opacity: reduce ? 0 : t.value >= 0.6 ? 1 : 0,
  }));

  return (
    <View style={styles.stage} accessibilityElementsHidden>
      <View style={styles.phone}>
        <View style={styles.card}>
          <View style={styles.thumb} />
          <View style={styles.meta}>
            <View style={styles.metaLine} />
            <View style={[styles.metaLine, styles.metaShort]} />
          </View>
        </View>
        <Animated.View style={[styles.button, buttonStyle]}>
          <Animated.Text style={[styles.buttonLabel, requestStyle]}>Request</Animated.Text>
          <Animated.View style={[styles.tick, sentStyle]}>
            <Svg width={16} height={16} viewBox="0 0 24 24">
              <Path d="M5 12.5l4.2 4.2L19 7" stroke={palette.white} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </Animated.View>
      </View>
      <Animated.View style={[styles.plane, planeStyle]}>
        <Svg width={26} height={26} viewBox="0 0 24 24">
          <Path d="M3 11.5L21 4l-7.2 16-2.3-6.2L3 11.5z" fill={palette.teal} />
        </Svg>
      </Animated.View>
      <Animated.View style={[styles.host, hostStyle]}>
        <View style={styles.avatar} />
        <Animated.View style={[styles.dot, dotStyle]} />
      </Animated.View>
      <Animated.View style={[styles.bubble, bubbleStyle]}>
        <View style={styles.dotTiny} />
        <View style={styles.dotTiny} />
        <View style={styles.dotTiny} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: 268,
    height: 190,
    alignSelf: 'center',
  },
  phone: {
    position: 'absolute',
    left: 28,
    top: 36,
    width: 118,
    height: 132,
    borderRadius: 18,
    backgroundColor: palette.white,
    borderWidth: 3,
    borderColor: palette.nightRoad,
    padding: 10,
    gap: 8,
  },
  card: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'center',
  },
  thumb: {
    width: 36,
    height: 28,
    borderRadius: 6,
    backgroundColor: palette.mint,
  },
  meta: { flex: 1, gap: 5 },
  metaLine: {
    height: 6,
    borderRadius: 3,
    backgroundColor: palette.nightRoad,
    width: '90%',
  },
  metaShort: { width: '60%', backgroundColor: '#969D9F' },
  button: {
    height: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonLabel: {
    color: palette.nightRoad,
    fontSize: 11,
    fontWeight: '800',
  },
  tick: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: palette.deepTeal,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plane: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  host: {
    position: 'absolute',
    right: 28,
    top: 48,
    width: 54,
    height: 54,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: palette.mint,
    borderWidth: 3,
    borderColor: palette.white,
  },
  dot: {
    position: 'absolute',
    right: -2,
    top: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: palette.yellow,
    borderWidth: 2,
    borderColor: palette.white,
  },
  bubble: {
    position: 'absolute',
    right: 18,
    top: 112,
    flexDirection: 'row',
    gap: 4,
    backgroundColor: palette.white,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  dotTiny: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: palette.teal,
  },
});
