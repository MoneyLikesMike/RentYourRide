import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { size, spacing, useThemeColors } from '../../constants/theme';
import BottomActions from './BottomActions';
import ScreenHeader from './ScreenHeader';
import TitleBlock from './TitleBlock';

/**
 * Result layout: back, a 168 illustration, centred title and subtitle, bottom actions.
 * Short phones start the column higher. The column scrolls if scaled text meets the buttons.
 */
export default function ResultScreen({
  title,
  subtitle,
  illustration,
  onBack,
  hideBack = false,
  backIcon = 'back',
  children,
}) {
  const colors = useThemeColors();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top = height < 700 ? 140 : 190;
  const actionsClearance =
    24 +
    4 +
    size.buttonHeight * 2 +
    spacing.buttonGap +
    Math.max(insets.bottom, spacing.bottomInset);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {hideBack ? (
        <View style={{ height: insets.top + 8 }} />
      ) : (
        <ScreenHeader onBack={onBack} icon={backIcon} />
      )}
      <ScrollView
        style={[styles.column, { top, bottom: actionsClearance }]}
        contentContainerStyle={styles.columnContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.art}>{illustration}</View>
        <TitleBlock title={title} subtitle={subtitle} align="center" />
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
    paddingHorizontal: 28,
    gap: 20,
  },
  art: {
    width: 168,
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
