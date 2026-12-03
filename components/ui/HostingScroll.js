import { createContext, useContext, useRef } from 'react';
import {
  InputAccessoryView,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { fonts, palette } from '../../constants/theme';

const FocusContext = createContext(() => {});

/** Scroll the focused field above the keyboard. No-op outside HostingScroll. */
export function useHostingFieldFocus() {
  return useContext(FocusContext);
}

export function HostingScroll({ children, contentContainerStyle }) {
  const scrollRef = useRef(null);

  const onFocus = (event) => {
    const node = event?.nativeEvent?.target;
    const scroll = scrollRef.current;
    if (node == null || !scroll?.scrollResponderScrollNativeHandleToKeyboard) return;
    setTimeout(() => {
      scroll.scrollResponderScrollNativeHandleToKeyboard(node, 240, true);
    }, 80);
  };

  return (
    <FocusContext.Provider value={onFocus}>
      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={contentContainerStyle}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="automatic"
      >
        {typeof children === 'function' ? children(onFocus) : children}
      </ScrollView>
    </FocusContext.Provider>
  );
}

/** Next / Done bar for iOS keyboards, including multiline fields. */
export function HostingKeyboardBar({ nativeID, onNext }) {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={nativeID}>
      <View style={styles.bar}>
        {onNext ? (
          <Pressable onPress={onNext} accessibilityLabel="Next" hitSlop={8}>
            <Text style={styles.next}>Next</Text>
          </Pressable>
        ) : <View />}
        <Pressable onPress={() => Keyboard.dismiss()} accessibilityLabel="Done" hitSlop={8}>
          <Text style={styles.done}>Done</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
  next: { fontFamily: fonts.heavy, fontSize: 16, color: palette.teal },
  done: { fontFamily: fonts.heavy, fontSize: 16, color: palette.teal },
});
