import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
  TextInput,
  Pressable,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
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
import { useAuth } from '../context/AuthContext';
import { getDeletionEligibility, deleteMyAccount, getMe } from '../services/usersApi';
import {
  isAppleSignInAvailable,
  isSocialAuthCancellation,
  signInWithAppleNative,
  signInWithGoogleNative,
} from '../services/socialAuthNative';

export default function DeleteAccountScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { signOut } = useAuth();
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [canDelete, setCanDelete] = useState(false);
  const [blockers, setBlockers] = useState([]);
  const [hasPassword, setHasPassword] = useState(false);
  const [googleConnected, setGoogleConnected] = useState(false);
  const [appleConnected, setAppleConnected] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [credits, setCredits] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [result, me] = await Promise.all([
        getDeletionEligibility(),
        getMe().catch(() => null),
      ]);
      setCanDelete(!!result?.canDelete);
      setBlockers(Array.isArray(result?.blockers) ? result.blockers : []);
      setHasPassword(!!result?.hasPassword);
      setGoogleConnected(!!result?.googleConnected);
      setAppleConnected(!!result?.appleConnected);
      if (me?.creditsBalance != null) setCredits(Number(me.creditsBalance));
    } catch (err) {
      setError(err?.message || 'Could not check whether this account can be deleted.');
      setCanDelete(false);
      setBlockers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const finishDelete = async (creds) => {
    setDeleting(true);
    setError('');
    try {
      await deleteMyAccount(creds);
      await signOut();
    } catch (err) {
      const blockersFromApi = err?.body?.blockers || err?.body?.message?.blockers;
      if (Array.isArray(blockersFromApi) && blockersFromApi.length) {
        setCanDelete(false);
        setBlockers(blockersFromApi);
      }
      setError(err?.message || 'Could not delete your account. Try again.');
      setDeleting(false);
    }
  };

  const confirmThenDelete = (creds) => {
    Alert.alert(
      'Delete your account?',
      'Your account will be deactivated now and permanently deleted after 30 days. Sign in during those 30 days to cancel.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: () => finishDelete(creds),
        },
      ],
    );
  };

  const goToTrips = () => {
    const tabNav = navigation.getParent();
    if (tabNav?.navigate) tabNav.navigate('RentalManagerScreen');
    else navigation.navigate('RentalManagerScreen');
  };

  const blocked = !loading && blockers.length > 0;
  const tripBlocker = blockers.find((blocker) => blocker.code === 'ACTIVE_TRIPS');

  if (!loading && tripBlocker) {
    const other = blockers.filter((blocker) => blocker.code !== 'ACTIVE_TRIPS');
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScreenHeader onBack={() => navigation.goBack()} />
        <View style={[styles.blockedBody, { paddingBottom: insets.bottom + 140 }]}>
          <View style={[styles.art, { backgroundColor: colors.warningTint }]}>
            <Ionicons name="calendar-outline" size={48} color={colors.primary} />
            <View style={styles.artX}>
              <Ionicons name="alert-circle" size={28} color={palette.yellow} />
            </View>
          </View>
          <Text style={[type.screenTitleCompact, { color: colors.text, textAlign: 'center' }]}>
            Finish your trips first
          </Text>
          <Text style={[type.subtitle, { color: colors.textSecondary, textAlign: 'center' }]}>
            You have an upcoming trip. Complete or cancel it, then try again.
          </Text>
          {other.map((blocker) => (
            <Text
              key={blocker.code}
              style={[type.helper, { color: colors.textSecondary, textAlign: 'center', marginTop: 12 }]}
            >
              {blocker.detail}
            </Text>
          ))}
        </View>
        <BottomActions>
          <Button label="Go to trips" onPress={goToTrips} />
          <Button label="Back" variant="secondary" onPress={() => navigation.goBack()} />
        </BottomActions>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 140 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.art, { backgroundColor: colors.errorTint }]}>
          <Ionicons name="person-circle-outline" size={48} color={palette.error} />
          <View style={styles.artX}>
            <Ionicons name="close-circle" size={28} color={palette.error} />
          </View>
        </View>
        <Text style={[type.screenTitleCompact, { color: colors.text, textAlign: 'center' }]}>
          Delete your account?
        </Text>
        <Text style={[type.subtitle, { color: colors.textSecondary, textAlign: 'center', marginBottom: 20 }]}>
          This removes your profile, listings, messages and reviews for good.
        </Text>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Row label="Trips and receipts" value="Removed" colors={colors} showDivider />
          <Row label="Listings" value="Removed" colors={colors} showDivider />
          <Row
            label="Credits"
            value={
              credits != null && credits > 0
                ? `$${credits.toFixed(2)} will be lost`
                : 'None on this account'
            }
            colors={colors}
          />
        </View>

        {loading ? <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} /> : null}
        {error ? (
          <Text style={[type.helper, { color: colors.error, marginTop: 12 }]}>{error}</Text>
        ) : null}

        {blocked
          ? blockers.map((blocker) => (
              <View
                key={blocker.code}
                style={[styles.blocker, { backgroundColor: colors.errorTint, borderColor: colors.separator }]}
              >
                <Text style={[type.buttonSmall, { color: colors.text }]}>{blocker.title}</Text>
                <Text style={[type.helper, { color: colors.textSecondary }]}>{blocker.detail}</Text>
                {blocker.code === 'ACTIVE_TRIPS' ? (
                  <Pressable onPress={goToTrips} style={{ marginTop: 8 }}>
                    <Text style={[type.link, { color: colors.link }]}>Go to trips</Text>
                  </Pressable>
                ) : null}
              </View>
            ))
          : null}

        {!loading && canDelete && hasPassword ? (
          <View style={{ marginTop: 16 }}>
            <Text style={[type.fieldLabel, { color: colors.textSecondary, marginBottom: 8 }]}>
              Password
            </Text>
            <TextInput
              style={[
                styles.passwordInput,
                { backgroundColor: colors.fill, color: colors.text, borderColor: colors.separator },
              ]}
              value={password}
              onChangeText={setPassword}
              placeholder="Enter your password"
              placeholderTextColor={colors.textTertiary}
              secureTextEntry
              autoCapitalize="none"
            />
          </View>
        ) : null}
      </ScrollView>

      {!loading && canDelete ? (
        <BottomActions>
          <Button
            label="Delete account"
            variant="danger"
            loading={deleting}
            onPress={() => {
              if (hasPassword) {
                if (!password.trim()) {
                  setError('Enter your password to continue.');
                  return;
                }
                confirmThenDelete({ password: password.trim() });
                return;
              }
              if (googleConnected) {
                signInWithGoogleNative()
                  .then((native) => confirmThenDelete({ googleIdToken: native.idToken }))
                  .catch((err) => {
                    if (!isSocialAuthCancellation(err)) {
                      setError(err?.message || 'Google sign-in failed.');
                    }
                  });
                return;
              }
              if (appleConnected && isAppleSignInAvailable()) {
                signInWithAppleNative()
                  .then((native) => confirmThenDelete({ appleIdentityToken: native.identityToken }))
                  .catch((err) => {
                    if (!isSocialAuthCancellation(err)) {
                      setError(err?.message || 'Apple sign-in failed.');
                    }
                  });
              }
            }}
            style={{ borderColor: colors.separator }}
          />
          <Button label="Keep my account" variant="secondary" onPress={() => navigation.goBack()} />
        </BottomActions>
      ) : blocked ? (
        <BottomActions>
          <Button label="Keep my account" onPress={() => navigation.goBack()} />
        </BottomActions>
      ) : null}
    </View>
  );
}

function Row({ label, value, colors, showDivider }) {
  return (
    <>
      <View style={styles.row}>
        <Text style={[type.buttonSmall, { color: colors.text }]}>{label}</Text>
        <Text style={[type.helper, { color: colors.textSecondary }]}>{value}</Text>
      </View>
      {showDivider ? <View style={[styles.divider, { backgroundColor: colors.separator }]} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 8 },
  art: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    position: 'relative',
  },
  artX: { position: 'absolute', right: 8, bottom: 8 },
  card: { borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 4 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  divider: { height: StyleSheet.hairlineWidth },
  blocker: {
    borderRadius: radius.card,
    borderWidth: 1,
    padding: 16,
    marginTop: 16,
  },
  blockedBody: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.screen,
    gap: 12,
  },
  passwordInput: {
    borderRadius: radius.field,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: fonts.semibold,
    fontSize: 16,
  },
});