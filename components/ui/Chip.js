import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, radius, useThemeColors } from '../../constants/theme';

/**
 * Capsule filter chip. Off is a surface outline. On is ink with a white label.
 */
export default function Chip({
  label,
  selected = false,
  onPress,
  icon,
  accessibilityLabel,
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[
        styles.chip,
        selected
          ? { backgroundColor: colors.dark, borderColor: colors.dark }
          : { backgroundColor: colors.surface, borderColor: colors.separator },
      ]}
    >
      {icon ? <View style={styles.icon}>{icon}</View> : null}
      <Text
        style={[
          styles.label,
          { color: selected ? colors.onDark : colors.text },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.button,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  icon: {
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 14,
    lineHeight: 20,
  },
});
