import { StyleSheet, Text, View } from 'react-native';
import { fonts, palette, useThemeColors } from '../../constants/theme';

/**
 * "Guests see / You earn" card on the price step.
 * Two stacked rows: label and detail on the left, amount on the right.
 */
export default function EarnLine({ guests, guestsDetail, earn, earnDetail }) {
  const colors = useThemeColors();

  return (
    <View style={[styles.card, { backgroundColor: colors.tinted }]}>
      <Row
        label="Guests see"
        detail={guestsDetail}
        amount={guests}
        labelColor={colors.textSecondary}
        amountColor={colors.text}
        detailColor={colors.textSecondary}
      />
      <Row
        label="You earn"
        detail={earnDetail}
        amount={earn}
        labelColor={palette.teal}
        amountColor={palette.teal}
        detailColor={colors.textSecondary}
      />
    </View>
  );
}

function Row({ label, detail, amount, labelColor, amountColor, detailColor }) {
  return (
    <View style={styles.row}>
      <View style={styles.left}>
        <Text style={[styles.label, { color: labelColor }]}>{label}</Text>
        {detail ? <Text style={[styles.detail, { color: detailColor }]}>{detail}</Text> : null}
      </View>
      <Text style={[styles.amount, { color: amountColor }]}>{amount}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  left: {
    flex: 1,
    gap: 2,
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 13,
  },
  detail: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    lineHeight: 16,
  },
  amount: {
    fontFamily: fonts.heavy,
    fontSize: 14,
    lineHeight: 18,
    textAlign: 'right',
  },
});
