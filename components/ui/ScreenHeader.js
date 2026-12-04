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
  right,
}) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();

  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]} accessible={false}>
      <View style={styles.row} accessible={false}>
        <IconButton icon={icon} onPress={onBack} accessibilityLabel={accessibilityLabel} />
        {title ? (
          <Text
            style={[styles.title, { color: colors.text }]}
            pointerEvents="none"
            accessible
            accessibilityRole="header"
          >
            {title}
          </Text>
        ) : null}
        {right ? <View style={styles.right}>{right}</View> : null}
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
    alignItems: 'flex-start',
  },
  right: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  title: {
    position: 'absolute',
    left: 48,
    right: 48,
    top: 0,
    bottom: 0,
    textAlign: 'center',
    textAlignVertical: 'center',
    lineHeight: 44,
    fontFamily: fonts.heavy,
    fontSize: 16,
  },
});
