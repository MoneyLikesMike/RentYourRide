import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import IconButton from './IconButton';

/**
 * Pinned header for the eight list-your-ride steps.
 * The screen places it above the scrolling step.
 */
export default function HostStepHeader({
  step = 1,
  total = 8,
  label,
  onBack,
  onSaveExit,
}) {
  const colors = useThemeColors();
  const done = Math.max(0, Math.min(total, step));

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <IconButton onPress={onBack} accessibilityLabel="Back" />
        <Text style={[styles.step, { color: colors.textSecondary }]} numberOfLines={1}>
          {`Step ${step} of ${total} · ${label}`}
        </Text>
        <Pressable accessibilityRole="button" onPress={onSaveExit} hitSlop={8}>
          <Text style={[styles.save, { color: colors.text }]}>Save and exit</Text>
        </Pressable>
      </View>
      <View style={styles.bars}>
        {Array.from({ length: total }, (_, index) => (
          <View
            key={index}
            style={[
              styles.bar,
              { backgroundColor: index < done ? palette.teal : colors.separator },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  step: {
    flex: 1,
    fontFamily: fonts.heavy,
    fontSize: 13,
  },
  save: {
    fontFamily: fonts.heavy,
    fontSize: 14,
  },
  bars: {
    flexDirection: 'row',
    gap: 4,
  },
  bar: {
    flex: 1,
    height: 4,
    borderRadius: 2,
  },
});
