import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { fonts, radius, shadow, useThemeColors } from '../../constants/theme';
import { useReduceMotion } from './useRiseIn';

/**
 * Capsule switch. `options` are `{ key, label, count }`.
 * The selected pill slides in 220ms. Reduce Motion jumps.
 */
export default function Segmented({ options, value, onChange }) {
  const colors = useThemeColors();
  const reduce = useReduceMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, options.findIndex((option) => option.key === value));
  const x = useSharedValue(index);

  useEffect(() => {
    if (reduce) {
      x.value = index;
      return;
    }
    x.value = withTiming(index, { duration: 220 });
  }, [index, reduce, x]);

  const inner = Math.max(0, width - 6);
  const segment = options.length > 0 ? inner / options.length : 0;
  const pillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value * segment }],
  }));

  return (
    <View
      accessibilityRole="tablist"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { backgroundColor: colors.fill }]}
    >
      {segment > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pill,
            shadow.pill,
            { width: segment, backgroundColor: colors.surface },
            pillStyle,
          ]}
        />
      ) : null}
      {options.map((option) => {
        const selected = option.key === value;
        const label = option.count != null ? `${option.label} ${option.count}` : option.label;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={label}
            onPress={() => onChange(option.key)}
            style={styles.option}
          >
            <Text style={[styles.label, { color: colors.text }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 40,
    borderRadius: radius.button,
    padding: 3,
    flexDirection: 'row',
  },
  pill: {
    position: 'absolute',
    top: 3,
    left: 3,
    bottom: 3,
    borderRadius: radius.button,
  },
  option: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 15,
  },
});
