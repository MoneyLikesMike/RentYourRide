import { InputAccessoryView, Keyboard, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { fonts, palette } from '../../constants/theme';

/** Shared nativeID for every number / decimal / phone pad in the app. */
export const NUMBER_PAD_ACCESSORY_ID = 'ryr-number-pad-done';

const NUMBER_PAD_TYPES = new Set(['number-pad', 'decimal-pad', 'phone-pad', 'numeric']);

export function isNumberPadKeyboard(keyboardType) {
  return NUMBER_PAD_TYPES.has(keyboardType);
}

/**
 * iOS bar above the number pad with Done (dismisses keyboard).
 * Mount once near the app root; TextInputs set inputAccessoryViewID={NUMBER_PAD_ACCESSORY_ID}.
 */
export default function NumberPadAccessory() {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={NUMBER_PAD_ACCESSORY_ID}>
      <View style={styles.bar}>
        <View />
        <Pressable onPress={() => Keyboard.dismiss()} accessibilityLabel="Done" hitSlop={8}>
          <Text style={styles.done}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#E7EEEE',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#C5D0D0',
  },
  done: { fontFamily: fonts.heavy, fontSize: 16, color: palette.teal },
});
