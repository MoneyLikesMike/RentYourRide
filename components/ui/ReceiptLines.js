import { StyleSheet, Text, View } from 'react-native';
import { fonts, useThemeColors } from '../../constants/theme';

/**
 * Label and amount rows, an optional grey detail, a divider, and a bold total.
 */
export default function ReceiptLines({ lines = [], total }) {
  const colors = useThemeColors();
  return (
    <View>
      {lines.map((line) => (
        <View key={`${line.label}-${line.amount}`} style={styles.line}>
          <View style={styles.labels}>
            <Text style={[styles.label, { color: colors.text }]}>{line.label}</Text>
            {line.detail ? (
              <Text style={[styles.detail, { color: colors.textSecondary }]}>{line.detail}</Text>
            ) : null}
          </View>
          <Text style={[styles.amount, { color: colors.text }]}>{line.amount}</Text>
        </View>
      ))}
      {total ? (
        <>
          <View style={[styles.divider, { backgroundColor: colors.separator }]} />
          <View style={styles.line}>
            <Text style={[styles.total, { color: colors.text }]}>{total.label}</Text>
            <Text style={[styles.total, { color: colors.text }]}>{total.amount}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
  },
  labels: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  detail: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 17,
  },
  amount: {
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginVertical: 6,
  },
  total: {
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
});
