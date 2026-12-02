import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, radius, useThemeColors } from '../../constants/theme';

/**
 * Single-select chips. Selected is ink with the contrasting label. The rest are outlined.
 */
export default function ChoiceChips({ options, value, onChange }) {
  const colors = useThemeColors();

  return (
    <View style={styles.wrap}>
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(option.key)}
            style={[
              styles.chip,
              selected
                ? { backgroundColor: colors.dark, borderColor: colors.dark }
                : { backgroundColor: colors.surface, borderColor: colors.separator },
            ]}
          >
            <Text style={[styles.label, { color: selected ? colors.onDark : colors.text }]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.button,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: fonts.heavy,
    fontSize: 14,
  },
});
