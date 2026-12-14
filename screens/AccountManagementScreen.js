import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  ScrollView,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { useUserProfile } from '../context/UserProfileContext';
import { useAuth } from '../context/AuthContext';
import { useListings } from '../context/ListingsContext';
import { getMe } from '../services/usersApi';
import LogoutSheet from '../components/profile/LogoutSheet';
import { ensureIdentityVerified, ensureHostProfilePhoto } from '../utils/verificationGates';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { RIDES_LOAD_FAILED, ridesListDetail } from '../utils/profileFormatters';

function RowIcon({ name, colors }) {
  return (
    <View style={[styles.iconTile, { backgroundColor: colors.tinted }]}>
      <Ionicons name={name} size={20} color={palette.teal} />
    </View>
  );
}

function ProfileRow({ icon, title, detail, onPress, colors, showDivider }) {
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={onPress}
        style={styles.row}
      >
        <RowIcon name={icon} colors={colors} />
        <View style={styles.rowText}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>{title}</Text>
          {detail ? (
            <Text style={[type.helper, { color: colors.textSecondary }]} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
      </Pressable>
      {showDivider ? <View style={[styles.divider, { backgroundColor: colors.separator }]} /> : null}
    </>
  );
}

function Group({ children, colors }) {
  return (
    <View style={[styles.group, shadow.card, { backgroundColor: colors.surface }]}>
      {children}
    </View>
  );
}

export default function AccountManagementScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();
  const { firstName, lastName, photoUri } = useUserProfile();
  const { getMyListings, refreshMyListingsFromApi } = useListings();
  const [licenseVerified, setLicenseVerified] = useState(null);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [ridesLoadFailed, setRidesLoadFailed] = useState(false);

  const displayName =
    [firstName, lastName]
      .map((s) => (s ?? '').trim())
      .filter(Boolean)
      .join(' ') || 'Guest';
  const initial = (firstName || displayName || 'G').trim().charAt(0).toUpperCase();
  const avatarUri = resolveMediaUrl(photoUri);
  const showPhoto = Boolean(avatarUri) && !photoFailed;
  useEffect(() => {
    setPhotoFailed(false);
  }, [avatarUri]);

  const { listedCount, draftCount } = useMemo(() => {
    try {
      const rows = getMyListings?.() || [];
      let listed = 0;
      let drafts = 0;
      rows.forEach((l) => {
        if (l.active === false) return;
        if (l.published !== true && l.draftStep != null) {
          drafts += 1;
          return;
        }
        const title = String(l.title || '').trim().toLowerCase();
        const vd = l.vehicleData && typeof l.vehicleData === 'object' ? l.vehicleData : null;
        const hasVehicle = Boolean(vd?.make || vd?.model || vd?.year || (l.vin && String(l.vin).trim()));
        if (title === 'my vehicle' && !hasVehicle) return;
        listed += 1;
      });
      return { listedCount: listed, draftCount: drafts };
    } catch {
      return { listedCount: 0, draftCount: 0 };
    }
  }, [getMyListings]);

  const ridesDetail = ridesLoadFailed && listedCount + draftCount === 0
    ? RIDES_LOAD_FAILED
    : ridesListDetail(listedCount, draftCount);

  useFocusEffect(
    useCallback(() => {
      refreshMyListingsFromApi?.()
        .then((ok) => setRidesLoadFailed(ok === false))
        .catch(() => setRidesLoadFailed(true));
      let cancelled = false;
      (async () => {
        try {
          const me = await getMe();
          if (!cancelled) setLicenseVerified(!!me.licenseVerified);
        } catch {
          /* keep prior */
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [refreshMyListingsFromApi]),
  );

  const openYourRides = async () => {
    if (!(await ensureIdentityVerified(navigation, { alertTitle: 'Verify your account to list' }))) {
      return;
    }
    if (!(await ensureHostProfilePhoto(navigation))) {
      return;
    }
    navigation.navigate('YourRidesScreen');
  };

  const confirmLogout = () => {
    setLogoutOpen(false);
    signOut();
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.scroll,
          { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 120 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[type.screenTitle, { color: colors.text }]}>Profile</Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="View profile"
          onPress={() => navigation.navigate('UserProfileScreen')}
          style={[styles.hero, shadow.card, { backgroundColor: colors.surface }]}
        >
          {showPhoto ? (
            <Image
              source={{ uri: avatarUri }}
              style={styles.avatar}
              onError={() => setPhotoFailed(true)}
            />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: palette.teal }]}>
              <Text style={styles.avatarLetter}>{initial}</Text>
            </View>
          )}
          <View style={styles.heroText}>
            <Text style={[type.buttonSmall, { color: colors.text }]} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>See your public profile</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </Pressable>

        {user && licenseVerified === false ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('VerificationStepsScreen')}
            style={[styles.licenceBanner, { backgroundColor: colors.tinted }]}
          >
            <View style={[styles.iconTile, { backgroundColor: colors.surface }]}>
              <Ionicons name="card-outline" size={20} color={palette.teal} />
            </View>
            <View style={styles.heroText}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Add your driver&apos;s licence</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                Needed before your first trip · 1 min
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
          </Pressable>
        ) : null}

        <Group colors={colors}>
          <ProfileRow
            icon="person-outline"
            title="Personal info"
            onPress={() => navigation.navigate('EditProfileScreen')}
            colors={colors}
            showDivider
          />
          <ProfileRow
            icon="lock-closed-outline"
            title="Login and security"
            onPress={() => navigation.navigate('ContactInformationScreen')}
            colors={colors}
            showDivider
          />
          <ProfileRow
            icon="card-outline"
            title="Payments"
            onPress={() => navigation.navigate('PaymentInformationScreen')}
            colors={colors}
            showDivider
          />
          <ProfileRow
            icon="notifications-outline"
            title="Notifications"
            onPress={() => navigation.navigate('NotificationsScreen')}
            colors={colors}
          />
        </Group>

        <Group colors={colors}>
          <ProfileRow
            icon="car-sport-outline"
            title="Your rides"
            detail={ridesDetail}
            onPress={openYourRides}
            colors={colors}
            showDivider
          />
          <ProfileRow
            icon="heart-outline"
            title="Favourites"
            onPress={() => navigation.navigate('FavouritesScreen')}
            colors={colors}
            showDivider
          />
          <ProfileRow
            icon="share-outline"
            title="Invite friends"
            detail="Give credit, get credit"
            onPress={() => navigation.navigate('ReferralsCreditsScreen')}
            colors={colors}
          />
        </Group>

        <Group colors={colors}>
          <ProfileRow
            icon="information-circle-outline"
            title="Help"
            onPress={() => navigation.navigate('HelpScreen')}
            colors={colors}
          />
        </Group>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log out"
          onPress={() => setLogoutOpen(true)}
          style={styles.logout}
        >
          <Text style={[type.buttonSmall, { color: palette.error }]}>Log out</Text>
        </Pressable>
      </ScrollView>

      <LogoutSheet
        visible={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        onConfirm={confirmLogout}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: {
    paddingHorizontal: spacing.screen,
    gap: spacing.sectionGap,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: radius.card,
    padding: 16,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: {
    fontFamily: fonts.heavy,
    fontSize: 22,
    color: palette.white,
  },
  heroText: { flex: 1, gap: 2 },
  licenceBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.card,
    padding: 14,
  },
  group: {
    borderRadius: radius.card,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  rowText: { flex: 1, gap: 2 },
  iconTile: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 62,
  },
  logout: {
    alignItems: 'center',
    paddingVertical: 8,
  },
});