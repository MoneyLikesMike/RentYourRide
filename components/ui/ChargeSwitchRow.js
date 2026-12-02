import { StyleSheet, Switch, Text, View } from 'react-native';
import { fonts, palette, radius, useThemeColors } from '../../constants/theme';

/**
 * One after-trip charge: icon, title, formula, amount, and a teal switch.
 */
export default function ChargeSwitchRow({ icon, title, detail, amount, value, onValueChange }) {
  const colors = useThemeColors();
  return (
    <View style={styles.row}>
      <View style={[styles.icon, { backgroundColor: colors.fill }]}>
        {icon || <View style={[styles.mark, { backgroundColor: palette.teal }]} />}
      </View>
      <View style={styles.text}>
        <Text style={[styles.title, { color: colors.text }]}>{title}</Text>
        {detail ? <Text style={[styles.detail, { color: colors.textSecondary }]}>{detail}</Text> : null}
      </View>
      <Text style={[styles.amount, { color: colors.text }]}>{amount}</Text>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.separator, true: palette.teal }}
        thumbColor={palette.white}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: radius.circle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mark: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: fonts.heavy,
    fontSize: 15,
  },
  detail: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 17,
  },
  amount: {
    fontFamily: fonts.heavy,
    fontSize: 15,
  },
});
