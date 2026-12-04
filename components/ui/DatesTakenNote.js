import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, palette, useThemeColors } from '../../constants/theme';

/** In-app replacement for the native "Dates unavailable" alert. */
export default function DatesTakenNote({ onChangeDates }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.box, { backgroundColor: colors.warningTint }]}>
      <Text style={[styles.copy, { color: colors.text }]}>
        Those dates are already booked or blocked.
      </Text>
      <Pressable accessibilityRole="button" onPress={onChangeDates} style={styles.button}>
        <Text style={styles.label}>Change dates</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: 16, padding: 14, gap: 10 },
  copy: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  button: {
    alignSelf: 'flex-start',
    backgroundColor: palette.teal,
    borderRadius: 999,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  label: { fontFamily: fonts.heavy, fontSize: 15, color: palette.white },
});
