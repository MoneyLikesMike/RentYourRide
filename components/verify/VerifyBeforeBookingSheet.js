import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { Path } from 'react-native-svg';
import Sheet from '../ui/Sheet';
import Button from '../ui/Button';
import LicenceScanArt from '../illustrations/LicenceScanArt';
import { fonts, palette, radius, useThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { startEmailVerification } from '../../services/authApi';
import { getAccessToken } from '../../services/authTokens';
import { getMe } from '../../services/usersApi';
import { buildAccountSetupSteps } from '../../utils/accountSetupSteps';
import { getDevVerificationMode } from '../../utils/devVerification';
import { beginLicenceCheck } from '../../services/diditLicenseFlow';
import { formatPhoneForDisplay } from '../../utils/phoneFormat';

function guestSteps(me) {
  return buildAccountSetupSteps(me).steps.filter((step) => step.id !== 'signup');
}

function previewSteps() {
  return [
    { id: 'email', status: 'incomplete' },
    { id: 'phone', status: 'incomplete' },
    { id: 'license', status: 'incomplete' },
  ];
}

function ShieldIcon() {
  const colors = useThemeColors();
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 3l7 3v6c0 4.2-2.8 7.4-7 9-4.2-1.6-7-4.8-7-9V6l7-3z"
        stroke={colors.onPrimary}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/**
 * Verify sheet over the current screen. Profile keeps VerificationStepsScreen.
 * `onComplete` runs once email, phone and licence are all done.
 */
export default function VerifyBeforeBookingSheet({ visible, navigation, onClose, onComplete, onPending }) {
  const colors = useThemeColors();
  const { user } = useAuth();
  const [me, setMe] = useState(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [covered, setCovered] = useState(false);
  const diditBusy = useRef(false);

  const refresh = useCallback(async () => {
    const preview = typeof __DEV__ !== 'undefined' && __DEV__ && getDevVerificationMode() === 'unverified';
    try {
      const next = await getMe();
      const done = guestSteps(next).every((step) => step.status === 'verified');
      // The Not verified switch forces the sheet open. A real completion still continues the booking.
      if (preview && !done) {
        setMe(null);
        return false;
      }
      setMe(next);
      return done;
    } catch (_) {
      if (preview) setMe(null);
      return false;
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (!visible) return undefined;
      let cancelled = false;
      (async () => {
        const done = await refresh();
        if (cancelled) return;
        setCovered(false);
        if (done) onComplete?.();
      })();
      return () => {
        cancelled = true;
      };
    }, [onComplete, refresh, visible]),
  );

  const devUnverified = typeof __DEV__ !== 'undefined' && __DEV__ && getDevVerificationMode() === 'unverified';
  const steps = devUnverified ? previewSteps() : guestSteps(me);
  const byId = Object.fromEntries(steps.map((step) => [step.id, step]));
  const email = user?.email || me?.email || 'your email';
  const phoneRaw = me?.phone || me?.phoneNumber || '';
  const phone = phoneRaw ? (formatPhoneForDisplay(phoneRaw) || phoneRaw) : '';

  const rows = [];
  if (byId.license && byId.license.status !== 'verified') {
    rows.push({
      id: 'license',
      title: "Driver's licence",
      detail: byId.license.status === 'pending' ? 'Still being reviewed' : 'Quick secure check',
      trailing: byId.license.status === 'pending' ? 'Review' : '1 min',
      onPress: () => openLicence(byId.license.status === 'pending'),
    });
  }
  if (byId.email && byId.email.status !== 'verified') {
    rows.push({
      id: 'email',
      title: 'Email',
      detail: `Tap the link we sent to ${email}`,
      trailing: 'Resend',
      onPress: sendEmail,
    });
  }
  if (byId.phone) {
    rows.push({
      id: 'phone',
      title: 'Phone number',
      detail: byId.phone.status === 'verified' ? phone || 'Verified' : 'Add and confirm your number',
      trailing: byId.phone.status === 'verified' ? 'Done' : 'Verify',
      done: byId.phone.status === 'verified',
      onPress: byId.phone.status === 'verified' ? null : () => leaveFor('AddPhoneNumberScreen'),
    });
  }

  function leaveFor(screen) {
    setCovered(true);
    navigation.navigate(screen);
  }

  function openLicence(pending) {
    if (pending) {
      if (onPending) onPending();
      else navigation.navigate('LicenseVerificationPendingScreen');
      return;
    }
    void startDidit();
  }

  async function startDidit() {
    if (diditBusy.current) return;
    diditBusy.current = true;
    setCovered(true);
    await new Promise((resolve) => setTimeout(resolve, 280));
    try {
      const result = await beginLicenceCheck(navigation, { stay: true });
      if (result?.type === 'already' || result?.approved) {
        const done = await refresh();
        setCovered(false);
        if (done) onComplete?.();
        return;
      }
      if (result?.type === 'pending') {
        setCovered(false);
        onPending?.();
        return;
      }
      if (result?.type === 'cancelled') setCovered(false);
    } catch (e) {
      Alert.alert('Could not start verification', e?.message || 'Please try again later.');
      setCovered(false);
    } finally {
      diditBusy.current = false;
    }
  }

  async function sendEmail() {
    if (emailBusy) return;
    setEmailBusy(true);
    try {
      const access = await getAccessToken();
      if (!access) throw new Error('Sign in again to verify your email.');
      const result = await startEmailVerification(access);
      if (result?.alreadyVerified) {
        Alert.alert('Already verified', 'Your email address is already verified.');
        const done = await refresh();
        if (done) onComplete?.();
        return;
      }
      Alert.alert('Check your email', `Verification email sent to ${email}. Open the link in that email to verify.`);
    } catch (e) {
      Alert.alert('Could not send email', e?.message || 'Try again later.');
    } finally {
      setEmailBusy(false);
    }
  }

  const licenceOpen = byId.license && byId.license.status !== 'verified';

  return (
    <Sheet visible={visible && !covered} onClose={onClose} dismissable>
      <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
        <Text style={[styles.title, { color: colors.text }]}>One quick check before your first trip</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Hosts hand keys only to verified guests. You only do this once.
        </Text>
        <LicenceScanArt />
        <View style={[styles.list, { backgroundColor: colors.fill }]}>
          {rows.map((row, index) => (
            <Pressable
              key={row.id}
              accessibilityRole={row.onPress ? 'button' : 'text'}
              onPress={row.onPress || undefined}
              style={[styles.row, index > 0 && { borderTopColor: colors.separator, borderTopWidth: StyleSheet.hairlineWidth }]}
            >
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>{row.title}</Text>
                <Text style={[styles.rowDetail, { color: colors.textSecondary }]}>{row.detail}</Text>
              </View>
              <View style={[styles.pill, { backgroundColor: row.done ? palette.mint : colors.surface }]}>
                <Text style={[styles.pillText, { color: row.done ? palette.deepTeal : colors.text }]}>{row.trailing}</Text>
              </View>
            </Pressable>
          ))}
        </View>
        {licenceOpen ? (
          <>
            <Button
              label="Verify my licence"
              icon={<ShieldIcon />}
              onPress={() => openLicence(byId.license.status === 'pending')}
            />
            <Text style={[styles.note, { color: colors.textSecondary }]}>
              Secure ID check by Didit, our verification partner.
            </Text>
          </>
        ) : null}
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { maxHeight: 560 },
  bodyContent: { gap: 14, paddingBottom: 8 },
  title: {
    fontFamily: fonts.display,
    fontSize: 26,
    lineHeight: 29,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 23,
    marginTop: -6,
  },
  list: {
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  rowDetail: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  pill: {
    borderRadius: radius.button,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  pillText: { fontFamily: fonts.heavy, fontSize: 12 },
  note: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    marginTop: -6,
  },
});
