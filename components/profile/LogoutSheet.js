import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Button from '../ui/Button';
import { radius, spacing, type, useThemeColors } from '../../constants/theme';

export default function LogoutSheet({ visible, onClose, onConfirm }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.fill}>
        <Pressable
          style={[styles.scrim, { backgroundColor: colors.scrim }]}
          onPress={onClose}
          accessibilityLabel="Close"
        />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(spacing.bottomInset, insets.bottom),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.separator }]} />
          <View style={[styles.artRing, { borderColor: colors.separator }]}>
            <View style={[styles.artInner, { backgroundColor: colors.tinted }]}>
              <Ionicons name="log-out-outline" size={36} color={colors.primary} />
            </View>
          </View>
          <Text style={[type.sheetTitle, styles.title, { color: colors.text }]}>Log out?</Text>
          <Text style={[type.subtitle, styles.sub, { color: colors.textSecondary }]}>
            Log back in anytime with Apple, Google or email.
          </Text>
          <View style={styles.actions}>
            <Button label="Log out" variant="danger" onPress={onConfirm} />
            <Button label="Cancel" variant="secondary" onPress={onClose} />
          </View>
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
    paddingHorizontal: spacing.screen,
    paddingTop: 10,
    alignItems: 'center',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 20,
  },
  artRing: {
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  artInner: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { textAlign: 'center', marginBottom: 8 },
  sub: { textAlign: 'center', marginBottom: 24, maxWidth: 320 },
  actions: { alignSelf: 'stretch', gap: spacing.buttonGap },
});