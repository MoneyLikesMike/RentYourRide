import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import IconButton from '../components/ui/IconButton';
import Button from '../components/ui/Button';
import BottomActions from '../components/ui/BottomActions';
import {
  fonts,
  palette,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useAccountSetupSteps } from '../hooks/useAccountSetupSteps';
import { startEmailVerification } from '../services/authApi';
import * as tokens from '../services/authTokens';
import { useAuth } from '../context/AuthContext';
import { beginLicenceCheck } from '../services/diditLicenseFlow';
import { formatPhoneForDisplay } from '../utils/phoneFormat';
import { getMe } from '../services/usersApi';

function StepRow({ icon, title, subtitle, trailing, onPress, colors, showDivider, done }) {
  return (
    <>
      <Pressable
        style={styles.stepRow}
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
      >
        <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
          <Ionicons name={icon} size={20} color={colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>{title}</Text>
          {subtitle ? (
            <Text style={[type.helper, { color: colors.textSecondary }]} numberOfLines={2}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        {done ? (
          <View style={styles.done}>
            <Ionicons name="checkmark-circle" size={18} color={colors.success} />
            <Text style={[type.linkSmall, { color: colors.success }]}>Done</Text>
          </View>
        ) : (
          trailing
        )}
      </Pressable>
      {showDivider ? <View style={[styles.divider, { backgroundColor: colors.separator }]} /> : null}
    </>
  );
}

export default function VerificationStepsScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { pending, verified } = useAccountSetupSteps();
  const { user } = useAuth();
  const [emailBusy, setEmailBusy] = useState(false);
  const [licenceBusy, setLicenceBusy] = useState(false);
  const [licenceError, setLicenceError] = useState('');
  const [phoneDisplay, setPhoneDisplay] = useState('');
  const forceLicenceUpdate = route?.params?.forceLicenceUpdate === true;

  React.useEffect(() => {
    getMe()
      .then((me) => {
        if (me?.phone) setPhoneDisplay(formatPhoneForDisplay(me.phone));
      })
      .catch(() => {});
  }, []);

  const licencePending = pending.some((s) => s.id === 'license');
  const licenceDone = verified.some((s) => s.id === 'license') && !forceLicenceUpdate;
  const emailDone = verified.some((s) => s.id === 'email');
  const phoneDone = verified.some((s) => s.id === 'phone');

  const sendEmailVerification = async () => {
    if (emailBusy) return;
    setEmailBusy(true);
    try {
      const access = await tokens.getAccessToken();
      if (!access) throw new Error('Sign in again to verify your email.');
      const result = await startEmailVerification(access);
      if (result?.alreadyVerified) {
        Alert.alert('Already verified', 'Your email address is already verified.');
        return;
      }
      Alert.alert(
        'Check your email',
        `Verification email sent to ${user?.email || 'the email on file'}. Open the link in that email to verify.`,
      );
    } catch (e) {
      Alert.alert('Could not send email', e?.message || 'Try again later.');
    } finally {
      setEmailBusy(false);
    }
  };

  const startLicence = async () => {
    if (licenceBusy) return;
    setLicenceError('');
    setLicenceBusy(true);
    try {
      await beginLicenceCheck(navigation, { force: forceLicenceUpdate || undefined });
    } catch (e) {
      setLicenceError(e?.message || 'Could not start verification. Please try again.');
    } finally {
      setLicenceBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={{ paddingTop: insets.top, alignItems: 'flex-end', paddingHorizontal: spacing.screen }}>
        <IconButton icon="close" onPress={() => navigation.goBack()} accessibilityLabel="Close" />
      </View>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[type.screenTitleCompact, { color: colors.text }]}>
          One quick check before your first trip
        </Text>
        <Text style={[type.subtitle, { color: colors.textSecondary, marginBottom: 20 }]}>
          Hosts hand keys only to verified guests. You only do this once.
        </Text>

        <LicencePreview colors={colors} />

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <StepRow
            icon="card-outline"
            title="Driver's licence"
            subtitle="Quick secure check"
            colors={colors}
            showDivider
            done={licenceDone}
            onPress={licenceDone ? undefined : startLicence}
            trailing={
              !licenceDone ? (
                <View style={styles.badgeRow}>
                  <View style={[styles.timeBadge, { backgroundColor: palette.yellow }]}>
                    <Text style={[type.linkSmall, { color: palette.nightRoad }]}>1 min</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                </View>
              ) : null
            }
          />
          <StepRow
            icon="mail-outline"
            title="Email"
            subtitle={
              emailDone
                ? 'Verified'
                : `Tap the link we sent to ${user?.email || 'your email'}`
            }
            colors={colors}
            showDivider
            done={emailDone}
            onPress={emailDone ? undefined : sendEmailVerification}
            trailing={
              !emailDone ? (
                <Pressable
                  onPress={sendEmailVerification}
                  style={[styles.resend, { backgroundColor: colors.tinted }]}
                >
                  <Text style={[type.linkSmall, { color: colors.link }]}>
                    {emailBusy ? '…' : 'Resend'}
                  </Text>
                </Pressable>
              ) : null
            }
          />
          <StepRow
            icon="phone-portrait-outline"
            title="Phone number"
            subtitle={phoneDisplay || 'Add your number'}
            colors={colors}
            done={phoneDone}
            onPress={
              phoneDone
                ? undefined
                : () => navigation.navigate('AddPhoneNumberScreen')
            }
            trailing={
              !phoneDone ? <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} /> : null
            }
          />
        </View>

        <View style={[styles.didit, { backgroundColor: colors.fill }]}>
          <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
          <Text style={[type.helper, { color: colors.textSecondary, flex: 1 }]}>
            Secure ID check by Didit, our verification partner.
          </Text>
        </View>
        {licenceError ? (
          <Text style={[type.helper, styles.licenceError, { color: palette.error }]}>
            {licenceError}
          </Text>
        ) : null}
      </ScrollView>
      <BottomActions>
        <Button
          label={forceLicenceUpdate ? 'Update my licence' : 'Verify my licence'}
          icon={<Ionicons name="shield-outline" size={20} color={colors.onPrimary} />}
          onPress={startLicence}
          loading={licenceBusy}
          disabled={!forceLicenceUpdate && licenceDone && emailDone && phoneDone}
        />
      </BottomActions>
    </View>
  );
}

function LicencePreview({ colors }) {
  return (
    <View style={[styles.licenceFrame, { backgroundColor: palette.nightRoad }]}>
      <View style={[styles.licenceCorner, styles.licenceCornerTL, { borderColor: palette.yellow }]} />
      <View style={[styles.licenceCorner, styles.licenceCornerTR, { borderColor: palette.yellow }]} />
      <View style={[styles.licenceCorner, styles.licenceCornerBL, { borderColor: palette.yellow }]} />
      <View style={[styles.licenceCorner, styles.licenceCornerBR, { borderColor: palette.yellow }]} />
      <View style={styles.licenceCard}>
        <View style={[styles.licencePhoto, { backgroundColor: colors.tinted }]} />
        <View style={styles.licenceLines}>
          <View style={[styles.licenceLine, { backgroundColor: colors.fill, width: '80%' }]} />
          <View style={[styles.licenceLine, { backgroundColor: colors.fill, width: '60%' }]} />
          <View style={[styles.licenceLine, { backgroundColor: colors.fill, width: '45%' }]} />
        </View>
        <Text style={styles.licenceFront}>FRONT</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 8 },
  card: { borderRadius: radius.card, paddingVertical: 4, marginBottom: 16 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  timeBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.button },
  resend: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.button },
  done: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  licenceFrame: {
    height: 168,
    borderRadius: radius.card,
    marginBottom: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  licenceCorner: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderWidth: 2,
  },
  licenceCornerTL: { top: 14, left: 18, borderRightWidth: 0, borderBottomWidth: 0 },
  licenceCornerTR: { top: 14, right: 18, borderLeftWidth: 0, borderBottomWidth: 0 },
  licenceCornerBL: { bottom: 14, left: 18, borderRightWidth: 0, borderTopWidth: 0 },
  licenceCornerBR: { bottom: 14, right: 18, borderLeftWidth: 0, borderTopWidth: 0 },
  licenceCard: {
    width: '78%',
    height: 108,
    borderRadius: 12,
    backgroundColor: palette.white,
    padding: 14,
    flexDirection: 'row',
    gap: 12,
  },
  licencePhoto: { width: 52, height: 64, borderRadius: 8 },
  licenceLines: { flex: 1, justifyContent: 'center', gap: 8 },
  licenceLine: { height: 8, borderRadius: 4 },
  licenceFront: {
    position: 'absolute',
    left: 14,
    bottom: 8,
    fontFamily: fonts.heavy,
    fontSize: 11,
    letterSpacing: 1,
    color: palette.teal,
  },
  didit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 14,
    borderRadius: radius.card,
  },
  licenceError: {
    marginTop: 12,
    textAlign: 'center',
  },
});