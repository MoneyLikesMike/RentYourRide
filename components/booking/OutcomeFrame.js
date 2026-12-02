import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import IconButton from '../ui/IconButton';
import Button from '../ui/Button';
import { fonts, palette, useThemeColors } from '../../constants/theme';

/**
 * Shared frame for Request sent and You're booked.
 * Close returns to Home.
 */
export default function OutcomeFrame({ title, highlight, subtitle, art, children, primary, secondary, onClose }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const night = colors.background !== palette.white;

  return (
    <View style={[styles.fill, { backgroundColor: colors.background }]}>
      <Svg style={styles.wash} pointerEvents="none">
        <Defs>
          <LinearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={night ? '#1B3438' : palette.mint} />
            <Stop offset="1" stopColor={colors.background} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="380" fill="url(#wash)" />
      </Svg>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16 }}>
        <IconButton icon="close" onPress={onClose} accessibilityLabel="Close" />
      </View>
      <View style={styles.body}>
        <View style={styles.art}>{art}</View>
        <Text style={[styles.title, { color: colors.text }]}>
          {title}
          {highlight ? <Text style={styles.highlight}>{highlight}</Text> : null}
        </Text>
        {subtitle ? <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{subtitle}</Text> : null}
        {children}
      </View>
      <View style={[styles.actions, { paddingBottom: Math.max(16, insets.bottom) }]}>
        <Button label={primary.label} onPress={primary.onPress} />
        {secondary ? (
          <Button label={secondary.label} variant="outline" onPress={secondary.onPress} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  wash: { position: 'absolute', left: 0, right: 0, top: 0, height: 380 },
  body: { flex: 1, paddingHorizontal: 20 },
  art: { marginTop: 8, marginBottom: 8 },
  title: {
    fontFamily: fonts.display,
    fontSize: 30,
    lineHeight: 36,
    textAlign: 'center',
  },
  highlight: {
    backgroundColor: 'rgba(251, 175, 93, 0.45)',
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 8,
  },
  actions: {
    paddingHorizontal: 20,
    gap: 10,
  },
});
