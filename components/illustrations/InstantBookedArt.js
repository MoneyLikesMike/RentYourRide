import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { fonts, palette } from '../../constants/theme';
import { useReduceMotion } from '../ui/useRiseIn';

const PLAY_MS = 3500;

/**
 * Calendar pops, the car parks, a ring and check appear once, then the scene idles.
 * Reduce Motion shows that finished frame with no confetti.
 */
export default function InstantBookedArt({ month = 'NOV', day = '27' }) {
  const reduce = useReduceMotion();
  const t = useSharedValue(reduce ? 1 : 0);
  const idle = useSharedValue(0);

  useEffect(() => {
    if (reduce) {
      t.value = 1;
      return undefined;
    }
    t.value = withTiming(1, { duration: PLAY_MS, easing: Easing.linear });
    idle.value = withDelay(
      2400,
      withRepeat(withTiming(1, { duration: 2800, easing: Easing.inOut(Easing.sin) }), -1, true),
    );
    return undefined;
  }, [idle, reduce, t]);

  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduce ? 1 : 0.7 + Math.min(1, t.value / 0.18) * 0.3 }, { translateY: idle.value * -4 }],
  }));
  const carStyle = useAnimatedStyle(() => {
    const u = reduce ? 1 : Math.min(1, Math.max(0, (t.value - 0.13) / 0.32));
    const settle = reduce ? 0 : t.value > 0.45 && t.value < 0.58 ? 3 : 0;
    return { transform: [{ translateX: -90 + u * 90 }, { translateY: settle }] };
  });
  const wheelStyle = useAnimatedStyle(() => {
    const spin = reduce ? 0 : Math.min(1, Math.max(0, (t.value - 0.13) / 0.32)) * 360;
    return { transform: [{ rotate: `${spin}deg` }] };
  });
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: reduce || t.value >= 0.56 ? 1 : 0,
    transform: [{ scale: reduce || t.value >= 0.58 ? 1 : 0.4 }],
  }));
  const confettiStyle = useAnimatedStyle(() => {
    if (reduce) return { opacity: 0 };
    const u = Math.min(1, Math.max(0, (t.value - 0.57) / 0.35));
    return { opacity: u === 0 || u > 0.95 ? 0 : 1 - u, transform: [{ translateY: -u * 36 }] };
  });

  return (
    <View style={styles.stage} accessibilityElementsHidden>
      <Animated.View style={[styles.card, cardStyle]}>
        <View style={styles.monthBar}>
          <Text style={styles.month}>{month}</Text>
        </View>
        <Text style={styles.day}>{day}</Text>
        <Animated.View style={[styles.badge, badgeStyle]}>
          <Svg width={18} height={18} viewBox="0 0 24 24">
            <Circle cx={12} cy={12} r={11} fill={palette.teal} />
            <Path d="M7 12.2l3 3 7-7" stroke={palette.white} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </Animated.View>
      <Animated.View style={[styles.car, carStyle]}>
        <View style={styles.body} />
        <View style={styles.cabin} />
        <Animated.View style={[styles.wheel, styles.wheelLeft, wheelStyle]} />
        <Animated.View style={[styles.wheel, styles.wheelRight, wheelStyle]} />
      </Animated.View>
      <Animated.View style={[styles.confetti, confettiStyle, { left: 70, backgroundColor: palette.yellow }]} />
      <Animated.View style={[styles.confetti, confettiStyle, { left: 150, backgroundColor: palette.teal }]} />
      <Animated.View style={[styles.confetti, confettiStyle, { left: 190, backgroundColor: palette.deepTeal }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    width: 268,
    height: 190,
    alignSelf: 'center',
  },
  card: {
    position: 'absolute',
    left: 74,
    top: 18,
    width: 120,
    height: 132,
    borderRadius: 18,
    backgroundColor: palette.white,
    overflow: 'hidden',
    alignItems: 'center',
  },
  monthBar: {
    alignSelf: 'stretch',
    backgroundColor: palette.deepTeal,
    paddingVertical: 6,
    alignItems: 'center',
  },
  month: {
    color: palette.white,
    fontFamily: fonts.heavy,
    fontSize: 12,
    letterSpacing: 1,
  },
  day: {
    marginTop: 8,
    fontFamily: fonts.display,
    fontSize: 48,
    color: palette.nightRoad,
  },
  badge: {
    position: 'absolute',
    right: 10,
    bottom: 12,
  },
  car: {
    position: 'absolute',
    left: 46,
    top: 128,
    width: 92,
    height: 36,
  },
  body: {
    position: 'absolute',
    left: 0,
    bottom: 6,
    width: 92,
    height: 18,
    borderRadius: 8,
    backgroundColor: palette.teal,
  },
  cabin: {
    position: 'absolute',
    left: 22,
    top: 0,
    width: 40,
    height: 16,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    backgroundColor: palette.deepTeal,
  },
  wheel: {
    position: 'absolute',
    bottom: 0,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: palette.nightRoad,
  },
  wheelLeft: { left: 12 },
  wheelRight: { right: 12 },
  confetti: {
    position: 'absolute',
    top: 70,
    width: 7,
    height: 7,
    borderRadius: 2,
  },
});
