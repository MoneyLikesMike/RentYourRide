import { StyleSheet, Text, TextInput, View } from 'react-native';
import { fonts, radius, useThemeColors } from '../../constants/theme';

/**
 * Capsule money field: a small label, "$", the amount, and an optional suffix.
 */
export default function MoneyField({
  label,
  value,
  onChangeText,
  suffix,
  help,
  editable = true,
}) {
  const colors = useThemeColors();

  return (
    <View style={styles.wrap}>
      <View style={[styles.field, { backgroundColor: colors.fill }]}>
        {label ? (
          <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
        ) : null}
        <View style={styles.amountRow}>
          <Text style={[styles.dollar, { color: colors.textSecondary }]}>$</Text>
          <TextInput
            accessibilityLabel={label || 'Amount'}
            value={value}
            onChangeText={onChangeText}
            editable={editable}
            keyboardType="decimal-pad"
            style={[styles.amount, { color: colors.text }]}
          />
          {suffix ? (
            <Text style={[styles.suffix, { color: colors.textSecondary }]}>{suffix}</Text>
          ) : null}
        </View>
      </View>
      {help ? (
        <Text style={[styles.help, { color: colors.textSecondary }]}>{help}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  field: {
    height: 58,
    borderRadius: radius.field,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 14,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  dollar: {
    fontFamily: fonts.heavy,
    fontSize: 18,
  },
  amount: {
    fontFamily: fonts.heavy,
    fontSize: 18,
    padding: 0,
    margin: 0,
    minWidth: 36,
  },
  suffix: {
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  help: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
  },
});
