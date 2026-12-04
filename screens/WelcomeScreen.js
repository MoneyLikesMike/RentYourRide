import { useEffect, useState } from 'react';
import {
  Animated,
  Image,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useColorScheme,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AgreeTermsSheet from '../components/AgreeTermsSheet';
import { useSocialAuth } from '../components/useSocialAuth';
import { AppleMark, GoogleMark } from '../components/ui/BrandMarks';
import Button from '../components/ui/Button';
import RoadScene from '../components/RoadScene';
import { useRiseIn } from '../components/ui/useRiseIn';
import { useAuth } from '../context/AuthContext';
import { signupRoute } from '../navigation/signupRoute';
import { navigationRef } from '../navigation/navigationRef';
import { fonts, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { markFirstScreenReady } from '../utils/launchReady';

const SCENE_HEIGHT = 614;
const LOGO = require('../design/redesign/01-get-started/assets/logo-white.png');

export default function WelcomeScreen({ navigation }) {
  const colors = useThemeColors();
  const night = useColorScheme() === 'dark';
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { signOut, user, acceptTerms } = useAuth();
  const [termsProvider, setTermsProvider] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [savingTerms, setSavingTerms] = useState(false);
  const { busy, showApple, onApple, onGoogle } = useSocialAuth(setTermsProvider);

  useEffect(() => {
    if (signupRoute(user) !== 'terms') return;
    setTermsProvider((current) => current || (user?.appleConnected ? 'apple' : 'google'));
  }, [user]);

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.heroBackground }]}
      onLayout={markFirstScreenReady}
    >
      <StatusBar barStyle="light-content" />
      <RoadScene
        key={night ? 'night' : 'day'}
        width={width}
        height={SCENE_HEIGHT}
        top={0.5127}
        carSize={64}
        sunX={0.86}
        sunY={0.28}
        clear={[0.1, 0.9]}
        night={night}
      />
      <View pointerEvents="box-none" style={styles.copy}>
        <Rise index={0}>
          <Image source={LOGO} style={styles.logo} resizeMode="contain" accessibilityLabel="Rent Your Ride" />
        </Rise>
        <Rise index={1}>
          <Text style={[type.heroTitle, styles.title, { color: colors.heroText }]}>
            Welcome to{'\n'}Rent Your Ride
          </Text>
        </Rise>
        <Rise index={2}>
          <Text style={[type.body, styles.subtitle, { color: colors.heroTextSecondary }]}>
            Rent a diverse selection of vehicles from local hosts, or earn with your own.
          </Text>
        </Rise>
      </View>
      <View
        style={[
          styles.panel,
          shadow.panel,
          {
            backgroundColor: colors.background,
            paddingBottom: Math.max(30, insets.bottom),
          },
        ]}
      >
        {showApple ? (
          <Rise index={3}>
            <Button
              label="Continue with Apple"
              variant="dark"
              icon={<AppleMark color={colors.onDark} />}
              loading={busy === 'apple'}
              disabled={busy != null && busy !== 'apple'}
              onPress={onApple}
            />
          </Rise>
        ) : null}
        <Rise index={showApple ? 4 : 3}>
          <Button
            label="Continue with Google"
            variant="outline"
            icon={<GoogleMark />}
            loading={busy === 'google'}
            disabled={busy != null && busy !== 'google'}
            onPress={onGoogle}
          />
        </Rise>
        <Rise index={showApple ? 5 : 4}>
          <Button
            label="Continue with email"
            variant="primary"
            onPress={() => navigation.navigate('AuthScreen', { tab: 'signup' })}
          />
        </Rise>
        <Text style={[styles.login, { color: colors.textMuted }]}>
          Already have an account?{' '}
          <Text
            accessibilityRole="link"
            onPress={() => navigation.navigate('AuthScreen', { tab: 'login' })}
            style={{ color: colors.link, fontFamily: fonts.heavy }}
          >
            Log in
          </Text>
        </Text>
        <QaWelcomeEntry />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Just looking? Explore rides first"
          onPress={() => {
            if (navigationRef.isReady()) {
              navigationRef.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
            }
          }}
        >
          <Text style={[styles.explore, { color: colors.textSecondary }]}>Just looking? Explore rides first</Text>
        </Pressable>
      </View>
      <AgreeTermsSheet
        visible={termsProvider != null}
        provider={termsProvider}
        email={user?.email}
        checked={agreed}
        onChange={setAgreed}
        agreeing={savingTerms}
        onAgree={async () => {
          setSavingTerms(true);
          try {
            await acceptTerms();
            setTermsProvider(null);
            setAgreed(false);
            navigation.reset({
              index: 0,
              routes: [{ name: 'VerifyPhone', params: { resume: true } }],
            });
          } catch (err) {
            setSavingTerms(false);
          }
        }}
        onCancel={() => {
          setTermsProvider(null);
          setAgreed(false);
          signOut();
        }}
      />
    </View>
  );
}

function QaWelcomeEntry() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return null;
  const Entry = require('../components/dev/QaDevMenu').QaWelcomeEntry;
  return <Entry />;
}

function Rise({ index, children }) {
  const style = useRiseIn(index);
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  copy: {
    position: 'absolute',
    top: 70,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 18,
  },
  logo: {
    width: 125,
    height: 44,
  },
  title: {
    textAlign: 'center',
  },
  subtitle: {
    textAlign: 'center',
  },
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 22,
    paddingHorizontal: spacing.welcomePanel,
    gap: spacing.buttonGap,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
  },
  login: {
    marginTop: 6,
    textAlign: 'center',
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 20,
  },
  explore: {
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: 14,
    lineHeight: 20,
  },
});
