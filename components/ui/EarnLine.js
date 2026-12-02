import { StyleSheet, Text, View } from 'react-native';
import { fonts, palette, useThemeColors } from '../../constants/theme';

/**
 * Mint "Guests see / You earn" card on the price step.
 */
export default function EarnLine({ guests, guestsDetail, earn, earnDetail }) {
  const colors = useThemeColors();

  return (
    <View style={styles.card}>
      <View style={styles.col}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Guests see</Text>
        <Text style={[styles.value, { color: colors.text }]}>{guests}</Text>
        {guestsDetail ? (
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{guestsDetail}</Text>
        ) : null}
      </View>
      <View style={[styles.rule, { backgroundColor: colors.separator }]} />
      <View style={styles.col}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>You earn</Text>
        <Text style={[styles.value, { color: palette.deepTeal }]}>{earn}</Text>
        {earnDetail ? (
          <Text style={[styles.detail, { color: colors.textSecondary }]}>{earnDetail}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: palette.mint,
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  col: {
    flex: 1,
    gap: 2,
  },
  rule: {
    width: 1,
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 12,
  },
  value: {
    fontFamily: fonts.heavy,
    fontSize: 15,
    lineHeight: 20,
  },
  detail: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 17,
  },
});
