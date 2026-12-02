import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Svg, Defs, LinearGradient, Stop, Rect, Path } from 'react-native-svg';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import InstantBolt from './InstantBolt';
import NewHostMark from './NewHostMark';
import { listingCardUri } from '../../utils/listingPhotos';
import {
  formatCadDollars,
  formatDistanceKm,
  formatListingTrustLine,
  formatListingVehicleType,
  getListingDistanceFromOrigin,
  getListingTripSubtotal,
  isNewHostListing,
} from '../../utils/listingCardMeta';

let GlassBlur = null;
try {
  GlassBlur = require('expo-blur').BlurView;
} catch (_) {
  GlassBlur = null;
}

/**
 * Photo card for Home strips and Results.
 * Same listing helpers and favourite toggle as ListingCard. No discount tags.
 */
export default function RideCard({
  listing,
  onPress,
  isFavorited = false,
  onToggleFavorite,
  bookingDates = null,
  searchOrigin = null,
  distanceKm: distanceKmProp = null,
  size = 'full',
}) {
  const colors = useThemeColors();
  const cover = listingCardUri(listing?.photos);
  const title = listing?.title || 'Ride';
  const price = Number(listing?.pricePerDay) || 0;
  const newHost = isNewHostListing(listing);
  const trust = formatListingTrustLine(listing);
  const distance =
    distanceKmProp != null
      ? distanceKmProp
      : getListingDistanceFromOrigin(listing, searchOrigin);
  const distanceLabel = formatDistanceKm(distance);
  const trip = getListingTripSubtotal(listing, bookingDates);
  const meta = [
    formatListingVehicleType(listing),
    distanceLabel ? `${distanceLabel} away` : null,
    trip ? `${formatCadDollars(trip.total)} total` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const trustSpoken = newHost ? 'New host' : trust ? trust.replace('★', '').trim() : '';
  const a11y = [
    title,
    trustSpoken,
    `$${price} a day`,
    listing?.instantBooking ? 'instant book' : null,
  ]
    .filter(Boolean)
    .join(', ');
  const height = size === 'strip' ? 330 : 320;
  const width = size === 'strip' ? 270 : undefined;
  const shadeId = `rideShade${String(listing?.id || 'card').replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={[styles.card, { height, width }]}
    >
      {cover ? (
        <Image source={{ uri: cover, cache: 'force-cache' }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.placeholder, { backgroundColor: colors.fill }]}>
          <Text style={[styles.placeholderText, { color: colors.textSecondary }]}>No photo</Text>
        </View>
      )}
      <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <LinearGradient id={shadeId} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.45" stopColor={palette.nightRoad} stopOpacity="0" />
            <Stop offset="1" stopColor={palette.nightRoad} stopOpacity="0.78" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${shadeId})`} />
      </Svg>

      {listing?.instantBooking ? (
        <View style={[styles.glass, styles.bolt]} accessibilityLabel="Instant book">
          <Glass />
          <InstantBolt size={20} />
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isFavorited ? 'Remove from favourites' : 'Save ride'}
        accessibilityState={{ selected: isFavorited }}
        disabled={typeof onToggleFavorite !== 'function'}
        onPress={() => onToggleFavorite?.(listing)}
        hitSlop={6}
        style={[styles.glass, styles.heart]}
      >
        <Glass />
        <Svg width={18} height={18} viewBox="0 0 24 24">
          <Path
            d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z"
            fill={isFavorited ? palette.white : 'transparent'}
            stroke={palette.white}
            strokeWidth={2}
          />
        </Svg>
      </Pressable>

      <View style={styles.footer} pointerEvents="none">
        <View style={styles.copy}>
          <Text style={styles.name} numberOfLines={1}>{title}</Text>
          {newHost ? (
            <NewHostMark size={14} color={palette.white} labelSize={13} />
          ) : trust ? (
            <Text style={styles.rating} numberOfLines={1}>
              {trust.startsWith('★') ? <Text style={{ color: palette.yellow }}>★ </Text> : null}
              {trust.replace(/^★\s*/, '')}
            </Text>
          ) : null}
          {meta ? (
            <Text style={styles.meta} numberOfLines={1}>{meta}</Text>
          ) : null}
        </View>
        <View style={styles.pricePill}>
          <Glass />
          <Text style={[styles.price, { color: colors.text }]}>${price}</Text>
          <Text style={[styles.perDay, { color: colors.textSecondary }]}>/day</Text>
        </View>
      </View>
    </Pressable>
  );
}

function Glass() {
  if (!GlassBlur) {
    return <View style={[StyleSheet.absoluteFill, styles.glassFill]} />;
  }
  return (
    <GlassBlur intensity={24} tint="light" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, styles.glassFill]} />
    </GlassBlur>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: palette.nightRoad,
    alignSelf: 'stretch',
  },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
  glass: {
    position: 'absolute',
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  glassFill: {
    backgroundColor: 'rgba(254,255,255,0.72)',
  },
  bolt: { top: 12, left: 12 },
  heart: { top: 12, right: 12 },
  footer: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 16,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  copy: { flex: 1, gap: 2 },
  name: {
    fontFamily: fonts.heavy,
    fontSize: 18,
    lineHeight: 22,
    color: palette.white,
  },
  rating: {
    fontFamily: fonts.heavy,
    fontSize: 13,
    lineHeight: 16,
    color: palette.white,
  },
  meta: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    lineHeight: 16,
    color: 'rgba(254,255,255,0.85)',
  },
  pricePill: {
    flexDirection: 'row',
    alignItems: 'baseline',
    overflow: 'hidden',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    gap: 2,
  },
  price: {
    fontFamily: fonts.heavy,
    fontSize: 15,
    lineHeight: 18,
  },
  perDay: {
    fontFamily: fonts.bold,
    fontSize: 12,
    lineHeight: 16,
  },
});
