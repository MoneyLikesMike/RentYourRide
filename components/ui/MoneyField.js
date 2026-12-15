import { useRef } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { fonts, radius, useThemeColors } from '../../constants/theme';
import { useHostingFieldFocus } from './HostingScroll';
import { NUMBER_PAD_ACCESSORY_ID } from './NumberPadAccessory';

/**
 * Capsule money field: a small label, "$", the amount, and an optional suffix.
 */
export default function MoneyField({
  label,
  value,
  onChangeText,
  suffix,
  help,
  editable = true,
  inputRef,
  accessoryID = NUMBER_PAD_ACCESSORY_ID,
}) {
  const colors = useThemeColors();
  const scrollField = useHostingFieldFocus();
  const innerRef = useRef(null);
  const setRef = (node) => {
    innerRef.current = node;
    if (typeof inputRef === 'function') inputRef(node);
    else if (inputRef) inputRef.current = node;
  };

  return (
    <View style={styles.wrap}>
      <Pressable onPress={() => innerRef.current?.focus()} style={[styles.field, { backgroundColor: colors.fill }]}>
        {label ? (
          <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>
        ) : null}
        <View style={styles.amountRow}>
          <Text style={[styles.dollar, { color: colors.textSecondary }]}>$</Text>
          <TextInput
            ref={setRef}
            accessibilityLabel={label || 'Amount'}
            value={value}
            onChangeText={onChangeText}
            editable={editable}
            keyboardType="decimal-pad"
            inputAccessoryViewID={accessoryID}
            onFocus={scrollField}
            style={[styles.amount, { color: colors.text }]}
          />
          {suffix ? (
            <Text style={[styles.suffix, { color: colors.textSecondary }]}>{suffix}</Text>
          ) : null}
        </View>
      </Pressable>
      {help ? (
        <Text style={[styles.help, { color: colors.textSecondary }]}>{help}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  field: {
    height: 58,
    minHeight: 58,
    borderRadius: radius.field,
    paddingHorizontal: 16,
    justifyContent: 'center',
    flexShrink: 0,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 14,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 24,
    gap: 4,
  },
  dollar: {
    fontFamily: fonts.heavy,
    fontSize: 18,
    lineHeight: 22,
  },
  amount: {
    fontFamily: fonts.heavy,
    fontSize: 18,
    lineHeight: 22,
    height: 22,
    padding: 0,
    margin: 0,
    minWidth: 36,
    flex: 1,
  },
  suffix: {
    fontFamily: fonts.semibold,
    fontSize: 15,
  },
  help: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
  },
});
