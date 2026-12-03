import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Image,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { Svg, Path, Circle } from 'react-native-svg';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import { useReduceMotion } from './ui/useRiseIn';
import InstantBolt from './ui/InstantBolt';
import NewHostMark from './ui/NewHostMark';
import { MAP_PROVIDER } from '../utils/mapProvider';
import { listingCoverUri } from '../utils/listingPhotos';
import { rideLabel } from '../utils/rideLabel';
import { getCurrentCoordinates } from '../utils/currentLocation';
import {
  formatCadDollars,
  formatDistanceKm,
  formatListingTrustLine,
  formatListingVehicleType,
  getListingDistanceFromOrigin,
  getListingTripSubtotal,
  isNewHostListing,
} from '../utils/listingCardMeta';
import { clusterMapPins, radiusKmForRegion } from '../utils/mapPinClusters';

function pinCoordinate(listing) {
  const latitude = Number(listing?.latitude);
  const longitude = Number(listing?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

function PinScale({ selected, reduce, children }) {
  const scale = useRef(new Animated.Value(selected ? 1.12 : 1)).current;
  useEffect(() => {
    if (reduce) {
      scale.setValue(selected ? 1.12 : 1);
      return;
    }
    Animated.spring(scale, {
      toValue: selected ? 1.12 : 1,
      useNativeDriver: true,
      speed: 18,
      bounciness: 7,
    }).start();
  }, [reduce, scale, selected]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

function PricePin({ price, instant, selected, night }) {
  const backgroundColor = selected
    ? night
      ? palette.teal
      : palette.nightRoad
    : night
      ? palette.nightRoad
      : palette.white;
  const color = selected
    ? night
      ? palette.nightRoad
      : palette.white
    : night
      ? palette.white
      : palette.nightRoad;
  return (
    <View style={styles.pinWrap} collapsable={false}>
      <View style={[styles.pin, { backgroundColor }]}>
        {instant ? <InstantBolt size={14} /> : null}
        <Text style={[styles.pinPrice, { color }]}>{price}</Text>
      </View>
      <View style={[styles.pointer, { backgroundColor }]} />
    </View>
  );
}

export default function ResultsMap({
  listings,
  bookingDates,
  searchOrigin,
  isFavorited,
  onToggleFavorite,
  onOpenListing,
  onSearchArea,
  onShowList,
  bottomOffset,
}) {
  const colors = useThemeColors();
  const night = colors.background === palette.nightRoad;
  const reduce = useReduceMotion();
  const mapRef = useRef(null);
  const quietUntil = useRef(Date.now() + 1600);
  const fittedRegion = useRef(null);
  const [region, setRegion] = useState(null);
  const [mapSize, setMapSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState(0);
  const [areaMoved, setAreaMoved] = useState(false);
  const [searching, setSearching] = useState(false);
  const [showUser, setShowUser] = useState(false);
  const pan = useRef(new Animated.Value(0)).current;
  const indexRef = useRef(0);

  const pins = useMemo(
    () =>
      listings
        .map((listing) => {
          const coordinate = pinCoordinate(listing);
          if (!coordinate) return null;
          return { id: String(listing.id), listing, ...coordinate };
        })
        .filter(Boolean),
    [listings],
  );

  const pinKey = pins.map((pin) => pin.id).join('|');
  useEffect(() => {
    setIndex(0);
    indexRef.current = 0;
    setAreaMoved(false);
  }, [pinKey]);

  const selected = pins[Math.min(index, Math.max(pins.length - 1, 0))] || null;
  const markers = useMemo(
    () =>
      clusterMapPins(pins, region, mapSize.width, mapSize.height, {
        selectedId: selected?.id || null,
      }),
    [pins, region, mapSize.width, mapSize.height, selected?.id],
  );

  const quiet = (ms = 700) => {
    quietUntil.current = Date.now() + ms;
  };

  const fit = (animated) => {
    const coords = pins.map((pin) => ({ latitude: pin.latitude, longitude: pin.longitude }));
    if (!coords.length || !mapRef.current) return;
    quiet(animated ? 1400 : 1200);
    mapRef.current.fitToCoordinates(coords, {
      edgePadding: { top: 96, right: 72, bottom: 250, left: 72 },
      animated: animated && !reduce,
    });
  };

  useEffect(() => {
    const timer = setTimeout(() => fit(!reduce), 60);
    return () => clearTimeout(timer);
    // Fit when the set of rides changes, including the first open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinKey]);

  const panTo = (pin) => {
    if (!pin || !mapRef.current) return;
    const next = {
      latitude: pin.latitude,
      longitude: pin.longitude,
      latitudeDelta: region?.latitudeDelta || 0.08,
      longitudeDelta: region?.longitudeDelta || 0.08,
    };
    quiet(reduce ? 200 : 500);
    mapRef.current.animateToRegion(next, reduce ? 0 : 350);
  };

  const selectIndex = (nextIndex) => {
    const clamped = Math.max(0, Math.min(pins.length - 1, nextIndex));
    indexRef.current = clamped;
    setIndex(clamped);
    panTo(pins[clamped]);
  };

  const responder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
      onPanResponderMove: (_, gesture) => {
        pan.setValue(gesture.dx);
      },
      onPanResponderRelease: (_, gesture) => {
        const current = indexRef.current;
        if (gesture.dx <= -48 && current < pins.length - 1) selectIndex(current + 1);
        else if (gesture.dx >= 48 && current > 0) selectIndex(current - 1);
        if (reduce) pan.setValue(0);
        else Animated.spring(pan, { toValue: 0, useNativeDriver: true, speed: 20, bounciness: 0 }).start();
      },
      onPanResponderTerminate: () => {
        pan.setValue(0);
      },
    }),
  ).current;

  const zoomCluster = (marker) => {
    if (!mapRef.current || !region) return;
    quiet(reduce ? 200 : 500);
    mapRef.current.animateToRegion(
      {
        latitude: marker.latitude,
        longitude: marker.longitude,
        latitudeDelta: Math.max(region.latitudeDelta / 2.4, 0.01),
        longitudeDelta: Math.max(region.longitudeDelta / 2.4, 0.01),
      },
      reduce ? 0 : 350,
    );
  };

  const showMyLocation = async () => {
    try {
      const coords = await getCurrentCoordinates();
      setShowUser(true);
      quiet(reduce ? 200 : 500);
      mapRef.current?.animateToRegion(
        {
          latitude: coords.latitude,
          longitude: coords.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        },
        reduce ? 0 : 400,
      );
    } catch (_) {
      Alert.alert('Location', 'Turn on location to see where you are.');
    }
  };

  const searchArea = async () => {
    if (!region || searching) return;
    setSearching(true);
    try {
      await onSearchArea({
        latitude: region.latitude,
        longitude: region.longitude,
        radiusKm: radiusKmForRegion(region),
      });
      setAreaMoved(false);
    } catch (_) {
      /* Leave the button up so they can try again. The screen keeps the rides it already has. */
    } finally {
      setSearching(false);
    }
  };

  const listing = selected?.listing;
  const cover = listing ? listingCoverUri(listing.photos) : null;
  const price = Number(listing?.pricePerDay) || 0;
  const trip = listing ? getListingTripSubtotal(listing, bookingDates) : null;
  const distance = listing ? formatDistanceKm(getListingDistanceFromOrigin(listing, searchOrigin)) : null;
  const meta = listing
    ? [formatListingVehicleType(listing), distance ? `${distance} away` : null].filter(Boolean).join(' · ')
    : '';
  const trust = listing ? formatListingTrustLine(listing) : null;
  const newHost = listing ? isNewHostListing(listing) : false;
  const controlsBottom = bottomOffset + (listing ? 148 : 88);

  const fallback = searchOrigin || pins[0] || { latitude: 49.9, longitude: -97.1 };

  return (
    <View
      style={styles.fill}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setMapSize({ width, height });
      }}
    >
      <MapView
        ref={mapRef}
        provider={MAP_PROVIDER}
        style={StyleSheet.absoluteFill}
        userInterfaceStyle={night ? 'dark' : 'light'}
        showsUserLocation={showUser}
        showsMyLocationButton={false}
        onMapReady={() => fit(!reduce)}
        initialRegion={{
          latitude: fallback.latitude,
          longitude: fallback.longitude,
          latitudeDelta: 0.18,
          longitudeDelta: 0.18,
        }}
        onRegionChangeComplete={(next) => {
          setRegion(next);
          if (Date.now() < quietUntil.current) {
            fittedRegion.current = next;
            return;
          }
          const base = fittedRegion.current;
          if (base) {
            const movedLat = Math.abs(next.latitude - base.latitude) > base.latitudeDelta * 0.2;
            const movedLng = Math.abs(next.longitude - base.longitude) > base.longitudeDelta * 0.2;
            if (!movedLat && !movedLng) return;
          }
          setAreaMoved(true);
        }}
      >
        {markers.map((marker) =>
          marker.kind === 'cluster' ? (
            <Marker
              key={marker.id}
              coordinate={{ latitude: marker.latitude, longitude: marker.longitude }}
              anchor={{ x: 0.5, y: 0.5 }}
              tracksViewChanges
              onPress={() => zoomCluster(marker)}
            >
              <View style={styles.cluster} collapsable={false}>
                <Text style={styles.clusterCount}>{marker.count}</Text>
              </View>
            </Marker>
          ) : (
            <Marker
              key={marker.id}
              coordinate={{ latitude: marker.pin.latitude, longitude: marker.pin.longitude }}
              anchor={{ x: 0.5, y: 1 }}
              zIndex={marker.id === selected?.id ? 5 : 1}
              tracksViewChanges
              onPress={() => {
                const next = pins.findIndex((pin) => pin.id === marker.id);
                if (next >= 0) selectIndex(next);
              }}
            >
              <PinScale selected={marker.id === selected?.id} reduce={reduce}>
                <PricePin
                  price={`$${Math.round(Number(marker.pin.listing.pricePerDay) || 0)}`}
                  instant={!!marker.pin.listing.instantBooking}
                  selected={marker.id === selected?.id}
                  night={night}
                />
              </PinScale>
            </Marker>
          ),
        )}
      </MapView>

      {areaMoved ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Search this area"
          onPress={searchArea}
          style={[styles.areaButton, { backgroundColor: colors.surface }]}
        >
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Circle cx="11" cy="11" r="7" stroke={colors.text} strokeWidth={2} />
            <Path d="M20 20l-3.5-3.5" stroke={colors.text} strokeWidth={2} strokeLinecap="round" />
          </Svg>
          <Text style={[styles.areaLabel, { color: colors.text }]}>
            {searching ? 'Searching…' : 'Search this area'}
          </Text>
        </Pressable>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="My location"
        onPress={showMyLocation}
        style={[styles.locate, { bottom: controlsBottom, backgroundColor: night ? colors.surface : palette.white }]}
      >
        <Svg width={20} height={20} viewBox="0 0 24 24">
          <Path d="M21 3 3 10.5l7.5 2.9L13.4 21z" fill={palette.deepTeal} />
        </Svg>
      </Pressable>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="List"
        onPress={onShowList}
        style={[styles.listButton, { bottom: controlsBottom, backgroundColor: colors.dark }]}
      >
        <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
          <Path
            d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"
            stroke={colors.onDark}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </Svg>
        <Text style={[styles.listLabel, { color: colors.onDark }]}>List</Text>
      </Pressable>

      {listing ? (
        <Animated.View
          {...responder.panHandlers}
          style={[
            styles.card,
            {
              bottom: bottomOffset,
              backgroundColor: colors.surface,
              transform: [{ translateX: pan }],
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${rideLabel(listing)}, $${Math.round(price)} a day`}
            onPress={() => onOpenListing(listing)}
            style={styles.cardPress}
          >
            {cover ? (
              <Image source={{ uri: cover }} style={styles.photo} />
            ) : (
              <View style={[styles.photo, { backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }]}>
                <Text style={{ color: colors.textSecondary, fontFamily: fonts.semibold, fontSize: 12 }}>No photo</Text>
              </View>
            )}
            <View style={styles.cardCopy}>
              <View style={styles.nameRow}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                  {rideLabel(listing)}
                </Text>
                {listing.instantBooking ? <InstantBolt size={16} /> : null}
              </View>
              {newHost ? (
                <NewHostMark size={14} color={colors.text} labelSize={13} />
              ) : trust ? (
                <Text style={[styles.trust, { color: colors.text }]} numberOfLines={1}>
                  {trust.startsWith('★') ? <Text style={{ color: palette.yellow }}>★ </Text> : null}
                  {trust.replace(/^★\s*/, '')}
                </Text>
              ) : null}
              {meta ? (
                <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>{meta}</Text>
              ) : null}
              <Text style={styles.priceLine} numberOfLines={1}>
                <Text style={[styles.price, { color: colors.text }]}>{`$${Math.round(price)}`}</Text>
                <Text style={[styles.priceRest, { color: colors.textSecondary }]}>
                  {` /day${trip ? ` · ${formatCadDollars(trip.total)} total` : ''}`}
                </Text>
              </Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isFavorited(listing.id) ? 'Remove from saved' : 'Save ride'}
            onPress={() => onToggleFavorite(listing)}
            hitSlop={8}
            style={styles.heart}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill={isFavorited(listing.id) ? palette.teal : 'none'}>
              <Path
                d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"
                stroke={isFavorited(listing.id) ? palette.teal : colors.textTertiary}
                strokeWidth={2}
              />
            </Svg>
          </Pressable>
        </Animated.View>
      ) : (
        <View style={[styles.emptyCard, { bottom: bottomOffset, backgroundColor: colors.surface }]}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No rides here</Text>
          <Text style={[styles.emptyBody, { color: colors.textSecondary }]}>
            Try zooming out or changing your dates.
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  pinWrap: { alignItems: 'center', paddingBottom: 6 },
  pin: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.button,
    shadowColor: palette.nightRoad,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  pinPrice: { fontFamily: fonts.heavy, fontSize: 14 },
  pointer: {
    width: 10,
    height: 10,
    marginTop: -6,
    borderRadius: 2,
    transform: [{ rotate: '45deg' }],
  },
  cluster: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: palette.nightRoad,
    shadowOpacity: 0.22,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  clusterCount: { fontFamily: fonts.heavy, fontSize: 15, color: palette.white },
  areaButton: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    height: 40,
    borderRadius: radius.button,
    shadowColor: palette.nightRoad,
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  areaLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  locate: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: palette.nightRoad,
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  listButton: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: radius.button,
    shadowColor: palette.nightRoad,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  listLabel: { fontFamily: fonts.heavy, fontSize: 15 },
  card: {
    position: 'absolute',
    left: 16,
    right: 16,
    borderRadius: 24,
    padding: 10,
    shadowColor: palette.nightRoad,
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  cardPress: { flexDirection: 'row', gap: 12 },
  photo: { width: 112, height: 112, borderRadius: 18 },
  cardCopy: { flex: 1, minWidth: 0, paddingTop: 4, paddingRight: 22, gap: 3 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontFamily: fonts.heavy, fontSize: 16 },
  trust: { fontFamily: fonts.heavy, fontSize: 13 },
  meta: { fontFamily: fonts.semibold, fontSize: 13 },
  priceLine: { marginTop: 'auto' },
  price: { fontFamily: fonts.heavy, fontSize: 17 },
  priceRest: { fontFamily: fonts.bold, fontSize: 13 },
  heart: { position: 'absolute', top: 16, right: 16 },
  emptyCard: {
    position: 'absolute',
    left: 24,
    right: 24,
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 16,
    alignItems: 'center',
    gap: 4,
    shadowColor: palette.nightRoad,
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
  },
  emptyTitle: { fontFamily: fonts.heavy, fontSize: 16, textAlign: 'center' },
  emptyBody: { fontFamily: fonts.semibold, fontSize: 14, textAlign: 'center' },
});
