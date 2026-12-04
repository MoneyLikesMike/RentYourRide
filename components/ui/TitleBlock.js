import { StyleSheet, Text, View } from 'react-native';
import { type as typeScale, useThemeColors } from '../../constants/theme';

/**
 * Screen title. `size` is "compact" (28) or "large" (30). `align` is "left" or "center".
 */
export default function TitleBlock({
  title,
  subtitle,
  align = 'left',
  size = 'compact',
}) {
  const colors = useThemeColors();
  const titleStyle = size === 'large' ? typeScale.screenTitle : typeScale.screenTitleCompact;
  const textAlign = align === 'center' ? 'center' : 'left';

  return (
    <View style={[styles.block, align === 'center' ? styles.center : null]}>
      <Text style={[titleStyle, { color: colors.text, textAlign }]}>{title}</Text>
      {subtitle ? (
        <Text
          style={[
            typeScale.subtitle,
            styles.subtitle,
            { color: colors.textSecondary, textAlign },
          ]}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { paddingTop: 8 },
  center: {
    alignItems: 'center',
  },
  subtitle: {
    marginTop: 8,
  },
});
