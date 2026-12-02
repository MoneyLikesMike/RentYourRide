import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, spacing, type as typeScale, useThemeColors } from '../../constants/theme';
import BottomActions from './BottomActions';
import ScreenHeader from './ScreenHeader';
import StatChips from './StatChips';
import TitleBlock from './TitleBlock';

/**
 * ResultScreen with a 310pt scene, a Carter One title, optional chips, then actions.
 * Pass `onClose` for a close button, or `onBack` for a back button.
 */
export default function Celebration({
  title,
  subtitle,
  scene,
  chips,
  note,
  onBack,
  onClose,
  children,
}) {
  const colors = useThemeColors();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top = height < 700 ? 96 : 120;
  const actionsClearance =
    24 +
    4 +
    size.buttonHeight * 2 +
    spacing.buttonGap +
    Math.max(insets.bottom, spacing.bottomInset);
  const headerPress = onClose || onBack;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader
        icon={onClose ? 'close' : 'back'}
        onBack={headerPress}
        accessibilityLabel={onClose ? 'Close' : 'Back'}
      />
      <ScrollView
        style={[styles.column, { top, bottom: actionsClearance }]}
        contentContainerStyle={styles.columnContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.scene}>{scene}</View>
        <TitleBlock title={title} subtitle={subtitle} align="center" size="compact" />
        {chips?.length ? <StatChips chips={chips} /> : null}
        {note ? <Text style={[typeScale.helper, styles.note, { color: colors.textSecondary }]}>{note}</Text> : null}
      </ScrollView>
      <BottomActions>{children}</BottomActions>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  column: {
    position: 'absolute',
    left: 0,
    right: 0,
  },
  columnContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 16,
  },
  scene: {
    width: 310,
    height: 222,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: {
    textAlign: 'center',
  },
});
