import React, { useCallback, useEffect, useState } from 'react';
import {
  AppState,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Notifications from 'expo-notifications';
import Button from '../components/ui/Button';
import IconButton from '../components/ui/IconButton';
import {
  fonts,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useListings } from '../context/ListingsContext';
import { getMe, getNotificationSettings, patchNotificationSettings } from '../services/usersApi';
import { formatPhoneForDisplay } from '../utils/phoneFormat';

const NOTIFICATION_PREFS_KEY = '@ryr_notification_prefs_v2';

const DEFAULTS = {
  textNotif: true,
  emailNotif: true,
  pushNotif: true,
  messages: true,
  hosting: true,
  reminders: true,
  news: false,
};

async function persistLocal(payload) {
  await AsyncStorage.setItem(NOTIFICATION_PREFS_KEY, JSON.stringify(payload));
}

function mergeSettings(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    textNotif: s.textNotif !== false,
    emailNotif: s.emailNotif !== false,
    pushNotif: s.pushNotif !== false,
    messages: s.messages !== false,
    hosting: s.hosting !== false,
    reminders: s.reminders !== false,
    news: s.news === true,
  };
}

function SettingsIcon({ name }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
      <Ionicons name={name} size={20} color={colors.primary} />
    </View>
  );
}

function PrefRow({
  icon,
  title,
  subtitle,
  trailing,
  colors,
  showDivider,
}) {
  return (
    <>
      <View style={styles.prefRow}>
        <SettingsIcon name={icon} />
        <View style={styles.prefText}>
          <Text style={[styles.prefTitle, { color: colors.text }]}>{title}</Text>
          {subtitle ? (
            <Text style={[styles.prefSubtitle, { color: colors.textSecondary }]}>{subtitle}</Text>
          ) : null}
        </View>
        <View style={styles.prefTrailing}>{trailing}</View>
      </View>
      {showDivider ? <View style={[styles.rowDivider, { backgroundColor: colors.separator }]} /> : null}
    </>
  );
}

export default function NotificationsScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady, user: authUser } = useAuth();
  const { getMyListings, refreshMyListingsFromApi } = useListings();

  const [prefs, setPrefs] = useState(DEFAULTS);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [pushOsGranted, setPushOsGranted] = useState(true);
  const [contact, setContact] = useState({ phone: '', email: authUser?.email || '' });

  const hasHosting = getMyListings().length >= 1;

  const refreshPushPermission = useCallback(async () => {
    try {
      const { status, ios } = await Notifications.getPermissionsAsync();
      const granted = status === 'granted' || ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
      setPushOsGranted(!!granted);
    } catch {
      setPushOsGranted(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(NOTIFICATION_PREFS_KEY);
        if (cancelled) return;
        if (raw) setPrefs(mergeSettings(JSON.parse(raw)));
      } catch {
        /* keep defaults */
      } finally {
        if (!cancelled) setPrefsLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshPushPermission();
    });
    return () => sub.remove();
  }, [refreshPushPermission]);

  useFocusEffect(
    useCallback(() => {
      refreshPushPermission();
      if (!prefsLoaded || !isAuthenticated || !isReady) return undefined;
      let cancelled = false;
      (async () => {
        refreshMyListingsFromApi().catch(() => {});
        try {
          const [s, me] = await Promise.all([getNotificationSettings(), getMe().catch(() => null)]);
          if (cancelled) return;
          const merged = mergeSettings(s);
          setPrefs(merged);
          await persistLocal(merged);
          if (me) {
            const phone = (me.phone || '').trim();
            setContact({
              phone: phone ? formatPhoneForDisplay(phone) : '',
              email: me.email || authUser?.email || '',
            });
          }
        } catch {
          /* offline */
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [prefsLoaded, isAuthenticated, isReady, authUser?.email, refreshPushPermission, refreshMyListingsFromApi]),
  );

  const patchRemote = useCallback(
    async (next) => {
      setPrefs(next);
      await persistLocal(next).catch(() => {});
      if (!isAuthenticated || !isReady) return;
      try {
        await patchNotificationSettings(next);
      } catch {
        /* ignore */
      }
    },
    [isAuthenticated, isReady],
  );

  const updatePref = (key, value) => {
    patchRemote({ ...prefs, [key]: value });
  };

  const switchColors = {
    trackColor: { false: colors.surface2, true: colors.primary },
    thumbColor: colors.surface,
  };

  const phoneLine = contact.phone
    ? `To ${contact.phone}, for things that can't wait.`
    : "To your mobile number, for things that can't wait.";
  const emailLine = contact.email
    ? `To ${contact.email}. Receipts always come here.`
    : 'Receipts always come here.';

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface2 }]}>
      <View style={[styles.headerBar, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <IconButton onPress={() => navigation.goBack()} accessibilityLabel="Back" />
          <Text style={[styles.headerTitle, { color: colors.text }]} accessibilityRole="header">
            Notifications
          </Text>
          <IconButton
            icon="notifications-outline"
            accessibilityLabel="Notification inbox"
            onPress={() => navigation.navigate('NotificationInboxScreen')}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + spacing.bottomInset }]}
        showsVerticalScrollIndicator={false}
      >
        {!pushOsGranted ? (
          <View style={[styles.pushBanner, { backgroundColor: colors.warningTint }]}>
            <Ionicons name="notifications-off-outline" size={22} color={colors.text} style={styles.bannerIcon} />
            <Text style={[type.body, styles.bannerText, { color: colors.text }]}>
              Push is off for Rent Your Ride. You have 8 hours to answer a booking request. Turn push on so you don't miss one.
            </Text>
            <Button
              label="Open iPhone Settings"
              variant="dark"
              onPress={() => Linking.openSettings()}
              style={styles.bannerButton}
            />
          </View>
        ) : null}

        <Text style={[styles.intro, { color: colors.textSecondary }]}>
          Choose how we reach you and what you hear about.
        </Text>

        <Text style={[styles.sectionLabel, { color: colors.text }]}>How we reach you</Text>
        <View style={[styles.card, { backgroundColor: colors.surface }, shadow.card]}>
          <PrefRow
            colors={colors}
            icon="notifications-outline"
            title="Push notifications"
            subtitle={pushOsGranted ? 'On this phone. The fastest way to hear about a trip.' : 'Off in your iPhone settings'}
            showDivider
            trailing={
              pushOsGranted ? (
                <Switch
                  value={prefs.pushNotif}
                  onValueChange={(v) => updatePref('pushNotif', v)}
                  {...switchColors}
                />
              ) : (
                <Pressable accessibilityRole="button" onPress={() => Linking.openSettings()} hitSlop={8}>
                  <Text style={[type.link, { color: colors.link }]}>Turn on</Text>
                </Pressable>
              )
            }
          />
          <PrefRow
            colors={colors}
            icon="phone-portrait-outline"
            title="Text messages"
            subtitle={phoneLine}
            showDivider
            trailing={
              <Switch
                value={prefs.textNotif}
                onValueChange={(v) => updatePref('textNotif', v)}
                {...switchColors}
              />
            }
          />
          <PrefRow
            colors={colors}
            icon="mail-outline"
            title="Email"
            subtitle={emailLine}
            trailing={
              <Switch
                value={prefs.emailNotif}
                onValueChange={(v) => updatePref('emailNotif', v)}
                {...switchColors}
              />
            }
          />
        </View>

        <Text style={[styles.sectionLabel, { color: colors.text }]}>What you hear about</Text>
        <View style={[styles.card, { backgroundColor: colors.surface }, shadow.card]}>
          <PrefRow
            colors={colors}
            icon="calendar-outline"
            title="Trips and bookings"
            subtitle="Confirmations, changes, cancellations."
            showDivider
            trailing={(
              <View style={[styles.alwaysOn, { backgroundColor: colors.surface2 }]}>
                <Ionicons name="lock-closed" size={12} color={colors.textTertiary} />
                <Text style={[styles.alwaysOnText, { color: colors.textTertiary }]}>Always on</Text>
              </View>
            )}
          />
          <PrefRow
            colors={colors}
            icon="chatbubble-outline"
            title="Messages"
            subtitle="When a host or guest writes to you."
            showDivider
            trailing={(
              <Switch
                value={prefs.messages}
                onValueChange={(v) => updatePref('messages', v)}
                {...switchColors}
              />
            )}
          />
          {hasHosting ? (
            <PrefRow
              colors={colors}
              icon="key-outline"
              title="Hosting"
              subtitle="New requests, extensions and payouts."
              showDivider
              trailing={(
                <Switch
                  value={prefs.hosting}
                  onValueChange={(v) => updatePref('hosting', v)}
                  {...switchColors}
                />
              )}
            />
          ) : null}
          <PrefRow
            colors={colors}
            icon="time-outline"
            title="Reminders"
            subtitle="Return time, check-in, reviews."
            showDivider
            trailing={(
              <Switch
                value={prefs.reminders}
                onValueChange={(v) => updatePref('reminders', v)}
                {...switchColors}
              />
            )}
          />
          <PrefRow
            colors={colors}
            icon="star-outline"
            title="News and offers"
            subtitle="Tips, deals and Rent Your Ride news. Email only."
            trailing={(
              <Switch
                value={prefs.news}
                onValueChange={(v) => updatePref('news', v)}
                {...switchColors}
              />
            )}
          />
        </View>

        <View style={[styles.footerCard, { backgroundColor: colors.tinted }]}>
          <Ionicons name="shield-checkmark-outline" size={22} color={colors.primary} />
          <Text style={[type.helper, styles.footerText, { color: colors.textMuted }]}>
            Even with everything off, we still email receipts, cancellations and anything about your safety or your account.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerBar: {
    paddingHorizontal: spacing.screen,
  },
  headerRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    ...type.body,
    fontFamily: fonts.heavy,
    fontSize: 16,
    textAlign: 'center',
    flex: 1,
  },
  scroll: {
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
  },
  intro: {
    ...type.subtitle,
    marginBottom: spacing.sectionGap,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: 15,
    marginBottom: 10,
  },
  card: {
    borderRadius: radius.card,
    paddingHorizontal: 16,
    paddingVertical: 4,
    marginBottom: spacing.sectionGap,
  },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 12,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prefText: { flex: 1, minWidth: 0 },
  prefTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    marginBottom: 4,
  },
  prefSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  prefTrailing: {
    marginLeft: 8,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 56,
  },
  alwaysOn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.button,
  },
  alwaysOnText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  pushBanner: {
    borderRadius: radius.card,
    padding: 16,
    marginBottom: spacing.sectionGap,
  },
  bannerIcon: { marginBottom: 8 },
  bannerText: { marginBottom: 14 },
  bannerButton: { alignSelf: 'stretch' },
  footerCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: radius.card,
    padding: 16,
    marginTop: 4,
  },
  footerText: { flex: 1 },
});