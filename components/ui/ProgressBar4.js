import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useReduceMotion } from './useRiseIn';

const PARTS = ['Booked', 'Check in', 'Drive', 'Return'];

/**
 * Four-part trip progress. Done and current parts are teal.
 * The current part pulses. Reduce Motion holds it still.
 */
export default function ProgressBar4({ current = 0 }) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (reduce) {
      pulse.value = 1;
      return undefined;
    }
    pulse.value = withRepeat(
      withTiming(0.45, { duration: 700, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
    return undefined;
  }, [pulse, reduce]);

  const pulseStyle = useAnimatedStyle(() => ({ opacity: pulse.value }));

  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: 4, now: current + 1 }}>
      <View style={styles.bars}>
        {PARTS.map((part, index) => {
          const done = index < current;
          const active = index === current;
          const fill = done || active ? palette.teal : colors.separator;
          return (
            <View key={part} style={[styles.track, { backgroundColor: colors.separator }]}>
              {done ? <View style={[styles.fill, { backgroundColor: fill }]} /> : null}
              {active ? (
                <Animated.View style={[styles.fill, { backgroundColor: palette.teal }, pulseStyle]} />
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={styles.labels}>
        {PARTS.map((part, index) => (
          <Text
            key={part}
            style={[
              styles.label,
              { color: index <= current ? colors.text : colors.textTertiary },
            ]}
          >
            {part}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bars: {
    flexDirection: 'row',
    gap: 6,
  },
  track: {
    flex: 1,
    height: 6,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 999,
  },
  labels: {
    flexDirection: 'row',
    marginTop: 6,
  },
  label: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.heavy,
    fontSize: 11,
  },
});
