import { useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AgreeTermsSheet from './AgreeTermsSheet';
import { useSocialAuth } from './useSocialAuth';
import { AppleMark, GoogleMark } from './ui/BrandMarks';
import Button from './ui/Button';
import IconButton from './ui/IconButton';
import { useAuth } from '../context/AuthContext';
import { navigationRef } from '../navigation/navigationRef';
import { fonts, radius, type, useThemeColors } from '../constants/theme';
import {
  clearGuestIntent,
  guestSheetTitle,
  subscribeGuestIntent,
} from '../utils/guestIntent';

export default function GuestAccountSheet() {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { user, acceptTerms, signOut } = useAuth();
  const [intent, setIntent] = useState(null);
  const [termsProvider, setTermsProvider] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [savingTerms, setSavingTerms] = useState(false);
  const { busy, showApple, onApple, onGoogle } = useSocialAuth(setTermsProvider);

  useEffect(() => subscribeGuestIntent(setIntent), []);

  const close = () => {
    clearGuestIntent();
    setTermsProvider(null);
    setAgreed(false);
  };

  const openAuth = (tab) => {
    setIntent(null);
    if (navigationRef.isReady()) {
      navigationRef.navigate('AuthScreen', { tab });
    }
  };

  return (
    <>
      <Modal visible={intent != null && !user} transparent animationType="slide" onRequestClose={close}>
        <View style={styles.fill}>
          <Pressable style={[styles.scrim, { backgroundColor: colors.scrim }]} onPress={close} accessibilityLabel="Close" />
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
            <View style={styles.closeRow}>
              <IconButton icon="close" onPress={close} accessibilityLabel="Close" />
            </View>
            <Text style={[type.sheetTitle, { color: colors.text }]}>
              {guestSheetTitle(intent?.reason)}
            </Text>
            <Text style={[type.subtitle, { color: colors.textSecondary }]}>
              Book rides, save favourites and message hosts. It takes less than a minute, and we'll bring you right back here.
            </Text>
            {showApple ? (
              <Button
                label="Continue with Apple"
                variant="dark"
                icon={<AppleMark color={colors.onDark} />}
                loading={busy === 'apple'}
                disabled={busy != null && busy !== 'apple'}
                onPress={onApple}
              />
            ) : null}
            <Button
              label="Continue with Google"
              variant="outline"
              icon={<GoogleMark />}
              loading={busy === 'google'}
              disabled={busy != null && busy !== 'google'}
              onPress={onGoogle}
            />
            <Button label="Continue with email" onPress={() => openAuth('signup')} />
            <Text style={[styles.login, { color: colors.textSecondary }]}>
              Already have an account?{' '}
              <Text
                accessibilityRole="link"
                onPress={() => openAuth('login')}
                style={{ color: colors.link, fontFamily: fonts.heavy }}
              >
                Log in
              </Text>
            </Text>
          </View>
        </View>
      </Modal>
      <AgreeTermsSheet
        visible={termsProvider != null}
        provider={termsProvider}
        email={user?.email}
        checked={agreed}
        onChange={setAgreed}
        agreeing={savingTerms}
        onCancel={() => {
          setTermsProvider(null);
          setAgreed(false);
          signOut();
        }}
        onAgree={async () => {
          setSavingTerms(true);
          try {
            await acceptTerms();
            setTermsProvider(null);
            setAgreed(false);
            if (navigationRef.isReady()) {
              navigationRef.reset({
                index: 0,
                routes: [{ name: 'VerifyPhone', params: { resume: true } }],
              });
            }
          } catch {
            setSavingTerms(false);
          }
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: { ...StyleSheet.absoluteFillObject },
  sheet: {
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: 20,
    gap: 10,
  },
  handle: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginTop: 8,
  },
  closeRow: { alignItems: 'flex-end', marginTop: -6 },
  login: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
    paddingVertical: 8,
  },
});
