import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  ScrollView,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import LogoutSheet from '../components/profile/LogoutSheet';
import { AppleMark, GoogleMark } from '../components/ui/BrandMarks';
import LicenseAlreadyApprovedModal from '../components/LicenseAlreadyApprovedModal';
import {
  fonts,
  palette,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { startEmailVerification } from '../services/authApi';
import * as tokens from '../services/authTokens';
import { getMe, linkApple, linkGoogle } from '../services/usersApi';
import { formatPhoneForDisplay } from '../utils/phoneFormat';
import { beginLicenceCheck } from '../services/diditLicenseFlow';
import {
  formatLicenseExpiry,
  formatPasswordChangedAt,
} from '../utils/profileFormatters';
import {
  isAppleSignInAvailable,
  isSocialAuthCancellation,
  signInWithAppleNative,
  signInWithGoogleNative,
} from '../services/socialAuthNative';

function Group({ children, colors }) {
  return (
    <View style={[styles.group, shadow.card, { backgroundColor: colors.surface }]}>
      {children}
    </View>
  );
}

function SectionTitle({ children, colors }) {
  return (
    <Text style={[styles.sectionTitle, { color: colors.text }]}>{children}</Text>
  );
}

function RowIcon({ name, colors, brand }) {
  if (brand === 'apple') {
    return (
      <View style={[styles.iconTile, { backgroundColor: colors.fill }]}>
        <AppleMark color={colors.text} />
      </View>
    );
  }
  if (brand === 'google') {
    return (
      <View style={[styles.iconTile, { backgroundColor: colors.fill }]}>
        <GoogleMark />
      </View>
    );
  }
  return (
    <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
      <Ionicons name={name} size={20} color={colors.primary} />
    </View>
  );
}

function VerifiedLine({ verified, text, colors }) {
  return (
    <View style={styles.verifiedRow}>
      {verified ? <Ionicons name="checkmark-circle" size={14} color={colors.success} /> : null}
      <Text style={[type.helper, { color: verified ? colors.success : colors.textSecondary }]}>
        {text}
      </Text>
    </View>
  );
}

function SignInRow({
  icon,
  brand,
  title,
  detail,
  actionLabel,
  onAction,
  colors,
  showDivider,
  actionMuted,
}) {
  return (
    <>
      <View style={styles.signInRow}>
        <RowIcon name={icon} brand={brand} colors={colors} />
        <View style={styles.signInText}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>{title}</Text>
          {detail}
        </View>
        {actionLabel ? (
          <Pressable onPress={onAction} accessibilityRole="button" hitSlop={8}>
            <Text style={[type.link, { color: actionMuted ? colors.textTertiary : colors.link }]}>
              {actionLabel}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {showDivider ? <View style={[styles.divider, { backgroundColor: colors.separator }]} /> : null}
    </>
  );
}

export default function ContactInformationScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady, user: authUser, signOut, applyUser } = useAuth();
  const [me, setMe] = useState(null);
  const [emailVerifyBusy, setEmailVerifyBusy] = useState(false);
  const [linkBusy, setLinkBusy] = useState(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [showLicenseUpdateConfirm, setShowLicenseUpdateConfirm] = useState(false);

  const load = useCallback(async () => {
    if (!isAuthenticated || !isReady) return;
    try {
      const row = await getMe();
      setMe(row);
    } catch {
      /* offline */
    }
  }, [isAuthenticated, isReady]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onVerifyEmail = async () => {
    if (emailVerifyBusy) return;
    setEmailVerifyBusy(true);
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
        `Verification email sent to ${me?.email || authUser?.email || 'the email on file'}. Open the link in that email to verify.`,
      );
    } catch (e) {
      Alert.alert('Could not send email', e?.message || 'Try again later.');
    } finally {
      setEmailVerifyBusy(false);
    }
  };

  const connectGoogle = async () => {
    if (linkBusy) return;
    setLinkBusy('google');
    try {
      const native = await signInWithGoogleNative();
      const updated = await linkGoogle(native.idToken);
      if (updated) await applyUser?.(updated);
      await load();
    } catch (e) {
      if (!isSocialAuthCancellation(e)) {
        Alert.alert('Could not connect Google', e?.message || 'Try again.');
      }
    } finally {
      setLinkBusy(null);
    }
  };

  const connectApple = async () => {
    if (linkBusy) return;
    setLinkBusy('apple');
    try {
      const native = await signInWithAppleNative();
      const updated = await linkApple(native.identityToken);
      if (updated) await applyUser?.(updated);
      await load();
    } catch (e) {
      if (!isSocialAuthCancellation(e)) {
        Alert.alert('Could not connect Apple', e?.message || 'Try again.');
      }
    } finally {
      setLinkBusy(null);
    }
  };

  const startLicence = () => {
    beginLicenceCheck(navigation).catch((e) => {
      Alert.alert('Could not start verification', e?.message || 'Please try again later.');
    });
  };

  const email = me?.email || authUser?.email || '';
  const phone = me?.phone ? formatPhoneForDisplay(me.phone) : '—';
  const passwordChangedLabel = formatPasswordChangedAt(me?.passwordChangedAt);
  const hasPassword = !!me?.hasPassword;
  const appleConnected = !!me?.appleConnected;
  const googleConnected = !!me?.googleConnected;
  const noPasswordNote = !hasPassword
    ? appleConnected && !googleConnected
      ? 'You sign in with Apple, so there\'s no password'
      : googleConnected && !appleConnected
        ? 'You sign in with Google, so there\'s no password'
        : appleConnected || googleConnected
          ? 'You sign in with Apple or Google, so there\'s no password'
          : null
    : null;
  const licenceExpiry = formatLicenseExpiry(me?.licenseExpiresAt);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Login and security" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 120 }]}
        showsVerticalScrollIndicator={false}
      >
        <SectionTitle colors={colors}>Sign-in details</SectionTitle>
        <Group colors={colors}>
          <SignInRow
            icon="mail-outline"
            title="Email"
            colors={colors}
            showDivider
            actionLabel="Change"
            onAction={() => navigation.navigate('ChangeEmailScreen', { currentEmail: email })}
            detail={(
              <VerifiedLine
                verified={!!me?.emailVerified}
                text={`${email}${me?.emailVerified ? ' · verified' : ''}`}
                colors={colors}
              />
            )}
          />
          <SignInRow
            icon="phone-portrait-outline"
            title="Phone"
            colors={colors}
            showDivider
            actionLabel={me?.phoneVerified ? 'Change' : 'Verify'}
            onAction={() => {
              if (me?.phoneVerified) {
                navigation.navigate('ChangePhoneNumberScreen');
              } else {
                navigation.navigate('VerifyPhone', { mode: 'contact' });
              }
            }}
            detail={(
              <VerifiedLine
                verified={!!me?.phoneVerified}
                text={`${phone}${me?.phoneVerified ? ' · verified' : ''}`}
                colors={colors}
              />
            )}
          />
          <SignInRow
            icon="lock-closed-outline"
            title="Password"
            colors={colors}
            actionLabel={hasPassword ? 'Change' : 'Add one'}
            onAction={() =>
              navigation.navigate('ChangePasswordScreen', {
                mode: hasPassword ? 'change' : 'set',
              })
            }
            detail={(
              noPasswordNote ? (
                <Text style={[type.helper, { color: colors.textSecondary }]}>
                  {noPasswordNote}
                </Text>
              ) : passwordChangedLabel ? (
                <Text style={[type.helper, { color: colors.textSecondary }]}>{passwordChangedLabel}</Text>
              ) : null
            )}
          />
        </Group>

        <SectionTitle colors={colors}>Connected sign-ins</SectionTitle>
        <Group colors={colors}>
          <SignInRow
            brand="apple"
            title="Apple"
            colors={colors}
            showDivider
            actionLabel={appleConnected ? 'Connected' : 'Connect'}
            actionMuted={appleConnected}
            onAction={appleConnected ? undefined : connectApple}
            detail={(
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                {appleConnected ? 'Used to sign in' : 'Not connected'}
              </Text>
            )}
          />
          <SignInRow
            brand="google"
            title="Google"
            colors={colors}
            actionLabel={googleConnected ? 'Connected' : 'Connect'}
            actionMuted={googleConnected}
            onAction={googleConnected ? undefined : connectGoogle}
            detail={(
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                {googleConnected ? 'Used to sign in' : 'Not connected'}
              </Text>
            )}
          />
        </Group>

        <SectionTitle colors={colors}>Verification</SectionTitle>
        <Group colors={colors}>
          <SignInRow
            icon="card-outline"
            title="Driver's licence"
            colors={colors}
            actionLabel={me?.licenseVerified ? 'Update' : 'Verify'}
            onAction={() => {
              if (me?.licenseVerified) setShowLicenseUpdateConfirm(true);
              else startLicence();
            }}
            detail={(
              <VerifiedLine
                verified={!!me?.licenseVerified}
                text={
                  me?.licenseVerified
                    ? `Verified${licenceExpiry ? ` · expires ${licenceExpiry}` : ''}`
                    : 'Needed before your first trip'
                }
                colors={colors}
              />
            )}
          />
        </Group>

        <View style={[styles.safety, { backgroundColor: colors.tinted }]}>
          <Ionicons name="shield-checkmark-outline" size={22} color={colors.primary} />
          <Text style={[type.helper, { color: colors.textMuted, flex: 1 }]}>
            We&apos;ll never ask for your password or a code by text or email. If something looks off,
            message us from Help.
          </Text>
        </View>

        <Group colors={colors}>
          <Pressable
            style={styles.actionRow}
            onPress={() => setLogoutOpen(true)}
            accessibilityRole="button"
          >
            <RowIcon name="log-out-outline" colors={colors} />
            <Text style={[type.buttonSmall, { color: colors.text, flex: 1 }]}>Log out</Text>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
          <View style={[styles.divider, { backgroundColor: colors.separator }]} />
          <Pressable
            style={styles.actionRow}
            onPress={() => navigation.navigate('DeleteAccountScreen')}
            accessibilityRole="button"
          >
            <View style={[styles.iconTile, { backgroundColor: colors.errorTint }]}>
              <Ionicons name="trash-outline" size={20} color={palette.error} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Delete account</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                Removes your profile for good
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
        </Group>
      </ScrollView>

      <LogoutSheet
        visible={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={() => {
          setLogoutOpen(false);
          signOut();
        }}
      />

      <LicenseAlreadyApprovedModal
        visible={showLicenseUpdateConfirm}
        onCancel={() => setShowLicenseUpdateConfirm(false)}
        onUpdate={() => {
          setShowLicenseUpdateConfirm(false);
          startLicence();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: {
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
    gap: 10,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    marginTop: 8,
    marginBottom: 4,
  },
  group: {
    borderRadius: radius.card,
    overflow: 'hidden',
    paddingVertical: 4,
  },
  signInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  signInText: { flex: 1, gap: 4 },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifiedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 66 },
  safety: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: radius.card,
    padding: 16,
    marginTop: 8,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
});