import React, { useMemo, useState, useEffect, useCallback } from 'react';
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
import IconButton from '../components/ui/IconButton';
import {
  fonts,
  palette,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useUserProfile } from '../context/UserProfileContext';
import { useListings } from '../context/ListingsContext';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { averageRatingFromReviews } from '../utils/guestListingReview';
import { useAuth } from '../context/AuthContext';
import { navigateToVehicleDetail } from '../utils/navigateRootStack';
import { startListRideFlow } from '../utils/verificationGates';
import { ListingStarRating } from '../components/ListingCard';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { sanitizeHostBioForDisplay } from '../utils/hostBioDisplay';
import { getMe } from '../services/usersApi';
import { listBookings } from '../services/bookingsApi';
import { formatLivesIn } from '../utils/profileFormatters';
import { getListingDisplayRating, getListingTripCount } from '../utils/listingRating';

const REVIEWS_PAGE_SIZE = 5;
const TAB_BAR_PAD = 100;

const ABOUT_PLACEHOLDER =
  "Tell hosts and guests about yourself and why you're a responsible, trustworthy person.";
const REVIEWS_PLACEHOLDER = 'Host or rent any ride to get reviews from your guests or hosts';

function formatReviewMonthYear(ts) {
  if (ts == null || !Number.isFinite(Number(ts))) return '';
  const d = new Date(Number(ts));
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-US', { month: 'long', year: 'numeric' });
}

function StatCell({ value, label, colors }) {
  return (
    <View style={styles.statCell}>
      <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
      <Text style={[type.helper, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

function VerifiedItem({ label, ok, colors }) {
  return (
    <View style={styles.verifiedItem}>
      <Ionicons name={ok ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={ok ? colors.success : colors.textTertiary} />
      <Text style={[type.body, { color: colors.text }]}>{label}</Text>
    </View>
  );
}

export default function UserProfileScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const profileUser = route.params?.profileUser;
  const highlightListings = Array.isArray(route.params?.highlightListings)
    ? route.params.highlightListings
    : null;
  const isOwnProfile =
    !profileUser ||
    (!!user?.id &&
      !!profileUser.userId &&
      String(profileUser.userId) === String(user.id));

  const { firstName, lastName, joinedYear, photoUri, aboutBio } = useUserProfile();
  const { canUseListingsHub, listings } = useListings();
  const { pendingRequests, activeRentals } = useGuestBookings();

  const [reviewsVisible, setReviewsVisible] = useState(REVIEWS_PAGE_SIZE);
  const [verified, setVerified] = useState({
    email: false,
    phone: false,
    licence: false,
  });
  const [livesLine, setLivesLine] = useState(null);
  const [joinedDisplay, setJoinedDisplay] = useState(null);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [completedTrips, setCompletedTrips] = useState(0);

  const ownedListings = useMemo(() => {
    if (!isOwnProfile) return highlightListings || [];
    return listings.filter((l) => l.owned !== false && l.published === true && l.active !== false);
  }, [isOwnProfile, highlightListings, listings]);

  const mergedProfileReviews = useMemo(() => {
    if (!isOwnProfile) return [];
    const seenReviews = new Set();
    const fromListings = [];
    ownedListings.forEach((l) => {
      (Array.isArray(l.guestReviews) ? l.guestReviews : []).forEach((r) => {
        const key = r.bookingId || `${l.id}-${r.submittedAt}-${r.rating}`;
        if (seenReviews.has(key)) return;
        seenReviews.add(key);
        const name = String(r.guestName || r.reviewerName || 'Guest').trim().split(/\s+/)[0] || 'Guest';
        fromListings.push({
          id: `l-${key}`,
          submittedAt: r.submittedAt || 0,
          vehicleTitle: (r.vehicleTitle || l.title || 'Ride').trim() || 'Ride',
          publicText: String(r.publicText || r.text || '').trim(),
          rating: Number(r.rating) || 0,
          reviewerName: name,
          reviewerPhotoUri: r.guestPhotoUri || null,
          reviewerRole: 'guest',
        });
      });
    });

    const bookingPool = [...pendingRequests, ...activeRentals];
    const fromHostReviews = bookingPool
      .filter((b) => b.hostReviewOfGuestSubmittedAt)
      .map((b) => {
        const ls = b.listingSnapshot || {};
        return {
          id: `b-${b.id}-${b.hostReviewOfGuestSubmittedAt}`,
          submittedAt: b.hostReviewOfGuestSubmittedAt,
          vehicleTitle: (ls.title || 'Ride').trim() || 'Ride',
          publicText: (b.hostReviewOfGuestPublic || '').trim(),
          rating: Number(b.hostReviewOfGuestRating) || 0,
          reviewerName: (ls.hostName || 'Host').trim() || 'Host',
          reviewerPhotoUri: ls.hostPhotoUri || null,
          reviewerRole: 'host',
        };
      });

    return [...fromListings, ...fromHostReviews].sort((a, b) => b.submittedAt - a.submittedAt);
  }, [isOwnProfile, ownedListings, pendingRequests, activeRentals]);

  useEffect(() => {
    setReviewsVisible(REVIEWS_PAGE_SIZE);
  }, [mergedProfileReviews.length]);

  const profileReviewCount = mergedProfileReviews.length;
  const profileAvgRating = useMemo(
    () => averageRatingFromReviews(mergedProfileReviews),
    [mergedProfileReviews],
  );

  const visibleReviews = useMemo(
    () => mergedProfileReviews.slice(0, reviewsVisible),
    [mergedProfileReviews, reviewsVisible],
  );
  const hasMoreReviews = mergedProfileReviews.length > reviewsVisible;

  const firstNameDisplay = isOwnProfile
    ? (firstName || '').trim() || 'Guest'
  : (profileUser?.displayName || 'Guest').split(' ')[0] || 'Guest';

  const profilePhotoUri = isOwnProfile
    ? photoUri
    : resolveMediaUrl(profileUser?.photoUri) || profileUser?.photoUri || null;

  const initial = firstNameDisplay.charAt(0).toUpperCase() || 'G';
  useEffect(() => {
    setPhotoFailed(false);
  }, [profilePhotoUri]);

  const rawAbout = isOwnProfile
    ? aboutBio?.trim() || ''
    : profileUser?.aboutBio?.trim() || '';
  const sanitizedAbout = sanitizeHostBioForDisplay(rawAbout);
  const aboutDisplay = sanitizedAbout || ABOUT_PLACEHOLDER;
  const aboutIsPlaceholder = !sanitizedAbout;

  useFocusEffect(
    useCallback(() => {
      if (!isOwnProfile) {
        setLivesLine(null);
        setJoinedDisplay(profileUser?.joinedYear ? `Joined ${profileUser.joinedYear}` : null);
        return undefined;
      }
      let cancelled = false;
      (async () => {
        try {
          const me = await getMe();
          if (cancelled) return;
          setVerified({
            email: !!me.emailVerified,
            phone: !!me.phoneVerified,
            licence: !!me.licenseVerified,
          });
          setLivesLine(formatLivesIn(me.addressCity, me.addressProvince));
          const year =
            joinedYear ||
            (me.createdAt ? new Date(me.createdAt).getFullYear() : null);
          setJoinedDisplay(year ? `Joined ${year}` : null);
          const [hostRows, guestRows] = await Promise.all([
            listBookings('host').catch(() => []),
            listBookings('guest').catch(() => []),
          ]);
          if (cancelled) return;
          const done = (rows) => (Array.isArray(rows) ? rows : []).filter(
            (row) => String(row?.status || '').toLowerCase() === 'completed',
          ).length;
          setCompletedTrips(done(hostRows) + done(guestRows));
        } catch {
          /* offline */
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [isOwnProfile, joinedYear, profileUser?.joinedYear]),
  );

  const subtitleParts = [livesLine, joinedDisplay].filter(Boolean);

  const openListing = useCallback(
    (listing) => {
      navigateToVehicleDetail(navigation, listing);
    },
    [navigation],
  );

  const ridesTitle = `${firstNameDisplay}'s rides`;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={{ paddingTop: insets.top, backgroundColor: colors.background }}>
        <View style={styles.navRow}>
          <IconButton icon="back" onPress={() => navigation.goBack()} />
          {isOwnProfile ? (
            <Pressable onPress={() => navigation.navigate('EditProfileScreen')} hitSlop={8}>
              <Text style={[type.link, { color: colors.link }]}>Edit</Text>
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.screen,
          paddingBottom: TAB_BAR_PAD + insets.bottom,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          {profilePhotoUri && !photoFailed ? (
            <Image
              source={{ uri: profilePhotoUri }}
              style={styles.avatar}
              onError={() => setPhotoFailed(true)}
            />
          ) : (
            <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: palette.teal }]}>
              <Text style={[styles.avatarLetter, { color: palette.white }]}>{initial}</Text>
            </View>
          )}
          <Text style={[type.screenTitleCompact, { color: colors.text }]}>{firstNameDisplay}</Text>
          {subtitleParts.length ? (
            <Text style={[type.helper, { color: colors.textSecondary }]}>
              {subtitleParts.join(' · ')}
            </Text>
          ) : null}
        </View>

        <View style={[styles.stats, { backgroundColor: colors.tinted }]}>
          <StatCell
            value={String(isOwnProfile
              ? completedTrips
              : ownedListings.reduce((max, listing) => Math.max(max, getListingTripCount(listing)), 0))}
            label="Trips"
            colors={colors}
          />
          <View style={[styles.statDivider, { backgroundColor: colors.separator }]} />
          <StatCell value={String(profileReviewCount)} label="Reviews" colors={colors} />
          <View style={[styles.statDivider, { backgroundColor: colors.separator }]} />
          <StatCell
            value={profileAvgRating != null ? profileAvgRating.toFixed(1) : '—'}
            label="Rating"
            colors={colors}
          />
        </View>

        {isOwnProfile ? (
          <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
            <Text style={[type.buttonSmall, { color: colors.text, marginBottom: 12 }]}>Verified</Text>
            <VerifiedItem label="Email" ok={verified.email} colors={colors} />
            <VerifiedItem label="Phone number" ok={verified.phone} colors={colors} />
            <VerifiedItem label="Driver's licence" ok={verified.licence} colors={colors} />
          </View>
        ) : null}

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Text style={[type.buttonSmall, { color: colors.text, marginBottom: 10 }]}>About</Text>
          <Text
            style={[
              type.body,
              { color: aboutIsPlaceholder ? colors.textTertiary : colors.textMuted },
            ]}
          >
            {aboutDisplay}
          </Text>
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Text style={[type.buttonSmall, { color: colors.text, marginBottom: 12 }]}>{ridesTitle}</Text>
          {ownedListings.length > 0 ? (
            ownedListings.map((listing) => {
              const rating = getListingDisplayRating(listing);
              const trips = getListingTripCount(listing);
              const price = listing.dailyRate != null ? `$${listing.dailyRate} a day` : '';
              const meta = [
                rating != null ? `★ ${rating.toFixed(1)}` : null,
                `${trips} trip${trips === 1 ? '' : 's'}`,
                price,
              ]
                .filter(Boolean)
                .join(' · ');
              const cover =
                resolveMediaUrl(listing.coverPhotoUrl) ||
                resolveMediaUrl(listing.photos?.[0]) ||
                listing.photos?.[0];
              return (
                <Pressable
                  key={String(listing.id)}
                  style={styles.rideRow}
                  onPress={() => openListing(listing)}
                  accessibilityRole="button"
                >
                  {cover ? (
                    <Image source={{ uri: cover }} style={styles.rideThumb} />
                  ) : (
                    <View style={[styles.rideThumb, { backgroundColor: colors.fill }]} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[type.buttonSmall, { color: colors.text }]} numberOfLines={1}>
                      {listing.title || 'Ride'}
                    </Text>
                    <Text style={[type.helper, { color: colors.textSecondary }]} numberOfLines={1}>
                      {meta}
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
                </Pressable>
              );
            })
          ) : (
            <View style={styles.ridesEmpty}>
              <Text style={[type.helper, { color: colors.textSecondary, textAlign: 'center' }]}>
                {isOwnProfile ? "You don't have any rides listed yet" : 'No rides to show'}
              </Text>
              {isOwnProfile && user ? (
                <Pressable
                  onPress={() => startListRideFlow(navigation, { canUseListingsHub })}
                  style={{ marginTop: 10 }}
                >
                  <Text style={[type.link, { color: colors.link }]}>List your ride</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <View style={styles.reviewsHead}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>Reviews</Text>
            {profileReviewCount > 0 ? (
              <Text style={[type.helper, { color: colors.textSecondary }]}>{profileReviewCount}</Text>
            ) : null}
          </View>
          {mergedProfileReviews.length > 0 ? (
            <>
              {visibleReviews.map((rev, index) => (
                <View
                  key={rev.id}
                  style={[
                    styles.reviewBlock,
                    index < visibleReviews.length - 1 && {
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: colors.separator,
                    },
                  ]}
                >
                  <View style={styles.reviewTop}>
                    <View style={styles.reviewerMeta}>
                      <View style={[styles.reviewAvatar, { backgroundColor: colors.fill }]}>
                        <Text style={[type.linkSmall, { color: colors.text }]}>
                          {(rev.reviewerName || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View>
                        <Text style={[type.buttonSmall, { color: colors.text }]}>{rev.reviewerName}</Text>
                        <Text style={[type.helper, { color: colors.textSecondary }]}>
                          {formatReviewMonthYear(rev.submittedAt)}
                          {rev.reviewerRole ? ` · ${rev.reviewerRole}` : ''}
                        </Text>
                      </View>
                    </View>
                    <ListingStarRating rating={rev.rating} size={14} />
                  </View>
                  {rev.publicText ? (
                    <Text style={[type.body, { color: colors.textMuted, marginTop: 8 }]}>{rev.publicText}</Text>
                  ) : (
                    <Text style={[type.helper, { color: colors.textTertiary, marginTop: 8 }]}>
                      No written review
                    </Text>
                  )}
                </View>
              ))}
              {hasMoreReviews ? (
                <Pressable
                  onPress={() => setReviewsVisible(mergedProfileReviews.length)}
                  style={{ marginTop: 12 }}
                >
                  <Text style={[type.link, { color: colors.link }]}>
                    See all {profileReviewCount} reviews
                  </Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <Text style={[type.helper, { color: colors.textTertiary }]}>{REVIEWS_PLACEHOLDER}</Text>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    height: 44,
  },
  hero: { alignItems: 'center', gap: 8, marginBottom: 20, marginTop: 8 },
  avatar: { width: 96, height: 96, borderRadius: 48 },
  avatarFallback: { alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { fontFamily: fonts.display, fontSize: 36 },
  stats: {
    flexDirection: 'row',
    borderRadius: radius.card,
    paddingVertical: 16,
    marginBottom: spacing.sectionGap,
  },
  statCell: { flex: 1, alignItems: 'center', gap: 4 },
  statValue: { fontFamily: fonts.heavy, fontSize: 22 },
  statDivider: { width: StyleSheet.hairlineWidth, marginVertical: 4 },
  card: {
    borderRadius: radius.card,
    padding: 16,
    marginBottom: spacing.sectionGap,
  },
  verifiedItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  rideRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  rideThumb: { width: 56, height: 56, borderRadius: 12 },
  ridesEmpty: { paddingVertical: 12 },
  reviewsHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reviewBlock: { paddingVertical: 14 },
  reviewTop: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  reviewerMeta: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  reviewAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});