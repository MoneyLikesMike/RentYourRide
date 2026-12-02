import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fonts, useThemeColors } from '../../constants/theme';
import IconButton from './IconButton';

/**
 * Back (or close) row under the status bar. The row itself is 44pt tall.
 */
export default function ScreenHeader({
  onBack,
  icon = 'back',
  accessibilityLabel,
  title,
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();

  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]}>
      <View style={styles.row}>
        <IconButton icon={icon} onPress={onBack} accessibilityLabel={accessibilityLabel} />
        {title ? (
          <Text style={[styles.title, { color: colors.text }]} pointerEvents="none">{title}</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 16,
  },
  row: {
    height: 44,
    justifyContent: 'center',
  },
  title: {
    position: 'absolute',
    left: 48,
    right: 48,
    textAlign: 'center',
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
});
