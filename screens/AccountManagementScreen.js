import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { fonts, palette, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { useUserProfile } from '../context/UserProfileContext';
import { useAuth } from '../context/AuthContext';
import { useListings } from '../context/ListingsContext';
import { useAccountSetupSteps } from '../hooks/useAccountSetupSteps';
import { ensureIdentityVerified, ensureHostProfilePhoto } from '../utils/verificationGates';
import { resolveMediaUrl } from '../utils/mediaUrl';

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
  const { getMyListings } = useListings();
  const { stepsLeft, progress, allDone } = useAccountSetupSteps();

  const displayName =
    [firstName, lastName]
      .map((s) => (s ?? '').trim())
      .filter(Boolean)
      .join(' ') || 'Guest';
  const initial = (firstName || displayName || 'G').trim().charAt(0).toUpperCase();
  const avatarUri = resolveMediaUrl(photoUri);
  const listedCount = useMemo(() => {
    try {
      return (getMyListings?.() || []).filter((l) => l.published === true || l.active !== false).length;
    } catch {
      return 0;
    }
  }, [getMyListings]);

  const openYourRides = async () => {
    if (!(await ensureIdentityVerified(navigation, { alertTitle: 'Verify your account to list' }))) {
      return;
    }
    if (!(await ensureHostProfilePhoto(navigation))) {
      return;
    }
    navigation.navigate('YourRidesScreen');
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
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.avatar} />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: palette.teal }]}>
              <Text style={styles.avatarLetter}>{initial}</Text>
            </View>
          )}
          <View style={styles.heroText}>
            <Text style={[type.buttonSmall, { color: colors.text }]} numberOfLines={1}>
              {displayName}
            </Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>View profile</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
        </Pressable>

        {user && !allDone ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('VerificationStepsScreen')}
            style={[styles.licenceBanner, { backgroundColor: colors.tinted }]}
          >
            <View style={[styles.iconTile, { backgroundColor: colors.surface }]}>
              <Ionicons name="card-outline" size={20} color={palette.teal} />
            </View>
            <View style={styles.heroText}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Add your driver's licence</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                Needed before your first trip · {Math.max(1, stepsLeft || 1)} min
                {Number.isFinite(progress) ? ` · ${Math.round(progress * 100)}%` : ''}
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
            detail={listedCount === 1 ? '1 listed' : listedCount > 1 ? `${listedCount} listed` : undefined}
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
            onPress={() => navigation.navigate('InviteFriendScreen')}
            colors={colors}
          />
        </Group>

        <Group colors={colors}>
          <ProfileRow
            icon="information-circle-outline"
            title="Help"
            onPress={() => navigation.navigate('HelpScreen')}
            colors={colors}
            showDivider
          />
          <ProfileRow
            icon="trash-outline"
            title="Delete account"
            onPress={() => navigation.navigate('DeleteAccountScreen')}
            colors={colors}
          />
        </Group>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Log out"
          onPress={() => signOut()}
          style={styles.logout}
        >
          <Text style={[type.buttonSmall, { color: palette.error }]}>Log out</Text>
        </Pressable>
      </ScrollView>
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
