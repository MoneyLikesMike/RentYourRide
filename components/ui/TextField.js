import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { radius, size, type, useThemeColors } from '../../constants/theme';
import { useHostingFieldFocus } from './HostingScroll';
import { NUMBER_PAD_ACCESSORY_ID, isNumberPadKeyboard } from './NumberPadAccessory';

/**
 * Filled field with the label inside the box, above the value.
 * `error={true}` is a red border with no message. A string error is the message.
 */
export default function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  helper,
  error,
  trailing,
  secureTextEntry,
  keyboardType,
  autoCapitalize,
  autoComplete,
  textContentType,
  returnKeyType,
  onSubmitEditing,
  inputRef,
  editable = true,
  onPress,
  onFocus,
  onBlur,
  testID,
  inputAccessoryViewID,
  ...rest
}) {
  const colors = useThemeColors();
  const scrollField = useHostingFieldFocus();
  const innerRef = useRef(null);
  const [focused, setFocused] = useState(false);
  const message = typeof error === 'string' ? error : '';
  const invalid = error === true || message.length > 0;
  const borderColor = invalid ? colors.error : focused ? colors.focus : 'transparent';
  const line = message || (!invalid && helper ? helper : '');
  const accessoryID =
    inputAccessoryViewID ??
    (isNumberPadKeyboard(keyboardType) ? NUMBER_PAD_ACCESSORY_ID : undefined);

  return (
    <View testID={testID ? `${testID}-wrap` : undefined}>
      <Pressable
        testID={testID}
        accessibilityLabel={label}
        onPress={() => (onPress ? onPress() : innerRef.current?.focus())}
        style={[
          styles.box,
          {
            backgroundColor: colors.fill,
            borderColor,
          },
        ]}
      >
        <View style={styles.copy} pointerEvents="box-none">
          <Text style={[type.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
          <TextInput
            {...rest}
            testID={testID ? `${testID}-input` : undefined}
            ref={mergeRefs(innerRef, inputRef)}
            value={value}
            onChangeText={onChangeText}
            placeholder={placeholder}
            placeholderTextColor={colors.textTertiary}
            secureTextEntry={secureTextEntry}
            keyboardType={keyboardType}
            autoCapitalize={autoCapitalize}
            autoComplete={autoComplete}
            textContentType={textContentType}
            returnKeyType={returnKeyType}
            onSubmitEditing={onSubmitEditing}
            editable={editable}
            inputAccessoryViewID={accessoryID}
            accessibilityLabel={label}
            accessibilityHint={message || undefined}
            onFocus={(event) => {
              setFocused(true);
              scrollField(event);
              onFocus?.(event);
            }}
            onBlur={(event) => {
              setFocused(false);
              onBlur?.(event);
            }}
            style={[type.fieldValue, styles.input, { color: colors.text }, rest.style]}
          />
        </View>
        {trailing ? <View style={styles.trailing}>{trailing}</View> : null}
      </Pressable>
      {line ? (
        <Text
          style={[
            type.helper,
            styles.helper,
            { color: invalid ? colors.error : colors.textSecondary },
          ]}
        >
          {line}
        </Text>
      ) : null}
    </View>
  );
}

function mergeRefs(...refs) {
  return (node) => {
    refs.forEach((ref) => {
      if (!ref) return;
      if (typeof ref === 'function') ref(node);
      else ref.current = node;
    });
  };
}

const styles = StyleSheet.create({
  box: {
    minHeight: size.fieldMinHeight,
    borderRadius: radius.field,
    borderWidth: 2,
    paddingVertical: 8,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  copy: {
    flex: 1,
  },
  input: {
    marginTop: 2,
    padding: 0,
  },
  trailing: {
    width: 20,
    height: 20,
    marginLeft: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helper: {
    paddingHorizontal: 4,
    marginTop: 6,
  },
});
