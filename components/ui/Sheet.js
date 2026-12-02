import { useRef } from 'react';
import { Modal, PanResponder, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import IconButton from './IconButton';
import { fonts, radius, type, useThemeColors } from '../../constants/theme';

/**
 * Bottom sheet: scrim, handle, close at the top left.
 * Scrim tap and a downward swipe close it, unless `dismissable` is false.
 */
export default function Sheet({
  visible,
  onClose,
  title,
  children,
  dismissable = true,
  topGap = null,
  titleInline = false,
  trailing = null,
  onBack = null,
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const sheetHeight = topGap != null ? Math.max(320, windowHeight - topGap) : null;
  const close = () => {
    if (dismissable) onClose?.();
  };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) => dismissable && gesture.dy > 8,
      onPanResponderRelease: (_, gesture) => {
        if (dismissable && gesture.dy > 70) onClose?.();
      },
    }),
  ).current;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={styles.fill}>
        <Pressable
          style={[styles.scrim, { backgroundColor: colors.scrim }]}
          onPress={close}
          accessibilityLabel="Close"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(20, insets.bottom),
              ...(sheetHeight ? { height: sheetHeight, maxHeight: sheetHeight } : null),
            },
          ]}
        >
          <View {...pan.panHandlers} style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.separator }]} />
          </View>
          {titleInline ? (
            <View style={styles.titleBar}>
              <View style={styles.leading}>
                <IconButton
                  icon={onBack ? 'back' : 'close'}
                  onPress={onBack || close}
                  accessibilityLabel={onBack ? 'Back' : 'Close'}
                />
              </View>
              {title ? (
                <Text style={[styles.inlineTitle, { color: colors.text }]} numberOfLines={1}>
                  {title}
                </Text>
              ) : null}
              <View style={styles.trailing}>{trailing}</View>
            </View>
          ) : (
            <>
              <View style={styles.closeRow}>
                <IconButton icon="close" onPress={close} accessibilityLabel="Close" />
              </View>
              {title ? (
                <Text style={[type.sheetTitle, styles.title, { color: colors.text }]}>{title}</Text>
              ) : null}
            </>
          )}
          {children}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFillObject },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20,
    maxHeight: '88%',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 8,
    paddingBottom: 4,
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: 3,
  },
  closeRow: {
    alignItems: 'flex-start',
  },
  title: {
    marginTop: 4,
    marginBottom: 12,
  },
  titleBar: {
    height: 44,
    justifyContent: 'center',
    marginBottom: 8,
  },
  leading: { position: 'absolute', left: 0, zIndex: 1 },
  trailing: { position: 'absolute', right: 0, zIndex: 1, alignItems: 'flex-end' },
  inlineTitle: {
    fontFamily: fonts.heavy,
    fontSize: 18,
    lineHeight: 24,
    textAlign: 'center',
    marginHorizontal: 64,
  },
});
