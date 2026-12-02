import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette, useThemeColors } from '../../constants/theme';

/**
 * Mint explanation: an icon tile, a teal title, and check-mark bullets.
 */
export default function ExplainBox({ title, points, icon = 'checkmark-circle' }) {
  const colors = useThemeColors();

  const night = colors.background === palette.nightRoad;

  return (
    <View style={[styles.box, { backgroundColor: colors.tinted }]}>
      <View style={styles.head}>
        <View style={[styles.tile, { backgroundColor: colors.surface }]}>
          <Ionicons name={icon} size={18} color={palette.teal} />
        </View>
        <Text style={[styles.title, { color: night ? palette.teal : palette.deepTeal }]}>{title}</Text>
      </View>
      {points.map((point) => (
        <View key={point} style={styles.point}>
          <Ionicons name="checkmark" size={16} color={palette.teal} />
          <Text style={[styles.pointText, { color: colors.text }]}>{point}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: 18,
    padding: 14,
    gap: 8,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
  point: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  pointText: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 14,
    lineHeight: 18,
  },
});
