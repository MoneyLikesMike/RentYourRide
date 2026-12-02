import { StyleSheet, Text, View } from 'react-native';
import { fonts, radius, useThemeColors } from '../../constants/theme';

/**
 * Small grey capsules under a celebration title.
 * `chips` are `{ label, icon }`.
 */
export default function StatChips({ chips = [] }) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      {chips.map((chip) => (
        <View key={chip.label} style={[styles.chip, { backgroundColor: colors.fill }]}>
          {chip.icon ? <View style={styles.icon}>{chip.icon}</View> : null}
          <Text style={[styles.label, { color: colors.text }]}>{chip.label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.button,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 13,
  },
});
