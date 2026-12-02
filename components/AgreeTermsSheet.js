import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from './ui/Button';
import TermsCheckbox from './ui/TermsCheckbox';
import { fonts, radius, type, useThemeColors } from '../constants/theme';

/**
 * Shown over Welcome after Apple or Google creates a new account.
 * Not dismissible except Cancel, which signs the person out.
 */
export default function AgreeTermsSheet({
  visible,
  provider,
  email,
  checked,
  onChange,
  onAgree,
  onCancel,
  agreeing,
}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const signedInWith = provider === 'google' ? 'Signed in with Google' : 'Signed in with Apple';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => {}}>
      <View style={styles.fill}>
        <View style={[styles.scrim, { backgroundColor: colors.scrim }]} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: Math.max(34, insets.bottom),
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.separator }]} />
          <View style={styles.account}>
            <View style={[styles.badge, { backgroundColor: colors.fill }]}>
              <Svg width={22} height={22} viewBox="0 0 24 24">
                <Path
                  d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"
                  fill="none"
                  stroke={colors.success}
                  strokeWidth={2}
                  strokeLinejoin="round"
                />
                <Path
                  d="M9 12l2 2 4-4"
                  fill="none"
                  stroke={colors.success}
                  strokeWidth={2}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            </View>
            <View style={styles.accountCopy}>
              <Text style={[styles.provider, { color: colors.success }]}>{signedInWith}</Text>
              {email ? (
                <Text style={[styles.email, { color: colors.textSecondary }]}>{email}</Text>
              ) : null}
            </View>
          </View>
          <View>
            <Text style={[type.sheetTitle, { color: colors.text }]}>One last thing</Text>
            <Text style={[type.subtitle, styles.subtitle, { color: colors.textSecondary }]}>
              Please agree to our terms to finish creating your account.
            </Text>
          </View>
          <TermsCheckbox checked={checked} onChange={onChange} labelSize={15} />
          <Button
            label="Agree and continue"
            disabled={!checked}
            loading={agreeing}
            onPress={onAgree}
          />
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" onPress={onCancel} style={styles.cancel}>
            <Text style={[styles.cancelLabel, { color: colors.textSecondary }]}>Cancel</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  scrim: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20,
    gap: 18,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 8,
  },
  account: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 4,
  },
  badge: {
    width: 44,
    height: 44,
    borderRadius: radius.circle,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountCopy: {
    flex: 1,
    gap: 2,
  },
  provider: {
    fontFamily: fonts.heavy,
    fontSize: 13,
    lineHeight: 16,
  },
  email: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 16,
  },
  subtitle: {
    marginTop: 8,
  },
  cancel: {
    alignSelf: 'center',
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  cancelLabel: {
    fontFamily: fonts.bold,
    fontSize: 14,
  },
});
