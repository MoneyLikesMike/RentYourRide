import { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Svg, Circle, Path } from 'react-native-svg';
import GooglePlacesAutocompleteField from '../components/GooglePlacesAutocompleteField';
import IconButton from '../components/ui/IconButton';
import { useListings } from '../context/ListingsContext';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import { createDefaultBookingDates, formatSearchDateRangeShort } from '../utils/bookingDatesDefaults';
import { resolveCurrentLocationQuery } from '../utils/currentLocation';
import { searchAndOpenResults } from '../utils/openRideSearch';
import { loadRecentSearches } from '../utils/recentSearches';
import { formatLocationLabel } from '../utils/searchLocation';

function SearchGlyph({ color }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Circle cx={11} cy={11} r={7} stroke={color} strokeWidth={2} />
      <Path d="M20 20l-3.5-3.5" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function PinGlyph({ color }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path
        d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Circle cx={12} cy={9.5} r={2.5} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

function PlaneGlyph({ color }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Path d="M2.5 13.5l19-8-5 15-4-6-6-1z" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

function LocateGlyph({ color }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={7} stroke={color} strokeWidth={2} />
      <Circle cx={12} cy={12} r={2.6} fill={color} />
      <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

function ClockGlyph({ color }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12} r={9} stroke={color} strokeWidth={2} />
      <Path d="M12 7v5l3 2" stroke={color} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

const LOCATION_EXPLAINED = '@ryr_location_explained';
const WINNIPEG_BIAS = { latitude: 49.8951, longitude: -97.1384 };

function dateLine(dates) {
  if (!dates) return 'Add dates';
  return formatSearchDateRangeShort(dates).replace(' - ', ' – ') || 'Add dates';
}

export default function WhereToScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { getListingsByCity, mergeRemoteListings } = useListings();
  const places = useRef(null);
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(true);
  const [recents, setRecents] = useState([]);
  const [bias, setBias] = useState(null);
  const [explainLocation, setExplainLocation] = useState(false);
  const [locationError, setLocationError] = useState('');

  const refreshRecents = useCallback(async () => {
    setRecents(await loadRecentSearches());
  }, []);

  useEffect(() => {
    refreshRecents();
  }, [refreshRecents]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const permission = await Location.getForegroundPermissionsAsync();
        if (permission?.status === 'granted') {
          let position = null;
          try {
            position = await Location.getLastKnownPositionAsync();
          } catch {
            position = null;
          }
          if (!position) {
            position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
          }
          const latitude = position?.coords?.latitude;
          const longitude = position?.coords?.longitude;
          if (!cancelled && Number.isFinite(latitude) && Number.isFinite(longitude)) {
            setBias({ latitude, longitude });
            return;
          }
        }
      } catch {
        /* ranking never asks for location */
      }
      const recent = await loadRecentSearches();
      const saved = (recent || []).find((row) => Number.isFinite(row?.latitude) && Number.isFinite(row?.longitude));
      if (!cancelled) setBias(saved ? { latitude: saved.latitude, longitude: saved.longitude } : WINNIPEG_BIAS);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const openPlace = useCallback(
    async ({ selection, typed }) => {
      const searchInput = selection?.query || typed || '';
      const city = selection?.city || '';
      navigation.navigate('CalendarScreen', {
        mode: 'booking',
        purpose: 'search',
        bookingDates: createDefaultBookingDates(),
        bookingSessionKey: Date.now(),
        searchContext: {
          searchInput,
          explicitCity: city,
          latitude: selection?.latitude,
          longitude: selection?.longitude,
          country: selection?.country,
          region: selection?.region || selection?.province,
          label: formatLocationLabel(city || searchInput),
        },
      });
    },
    [navigation],
  );

  const openCurrentLocation = useCallback(async () => {
    const seen = await AsyncStorage.getItem(LOCATION_EXPLAINED).catch(() => '1');
    if (!seen) {
      setExplainLocation(true);
      return;
    }
    setLocationError('');
    try {
      const loc = await resolveCurrentLocationQuery();
      if (!loc) {
        setLocationError("Couldn't find your location — type a city instead.");
        return;
      }
      navigation.navigate('CalendarScreen', {
        mode: 'booking',
        purpose: 'search',
        bookingDates: createDefaultBookingDates(),
        bookingSessionKey: Date.now(),
        searchContext: {
          searchInput: loc.query,
          explicitCity: loc.city,
          latitude: loc.latitude,
          longitude: loc.longitude,
          country: loc.country,
          region: loc.region,
          label: formatLocationLabel(loc.city || loc.query),
        },
      });
    } catch {
      setLocationError("Couldn't find your location — type a city instead.");
    }
  }, [navigation]);

  const openRecent = useCallback(
    (row) => {
      if (!row.dates) {
        navigation.navigate('CalendarScreen', {
          mode: 'booking',
          purpose: 'search',
          bookingDates: createDefaultBookingDates(),
          bookingSessionKey: Date.now(),
          searchContext: {
            searchInput: row.query,
            explicitCity: row.city,
            latitude: row.latitude,
            longitude: row.longitude,
            country: row.country,
            region: row.region,
            label: row.label,
          },
        });
        return;
      }
      const dates = row.dates;
      searchAndOpenResults(
        navigation,
        { getListingsByCity, mergeRemoteListings },
        {
          searchInput: row.query,
          explicitCity: row.city,
          latitude: row.latitude,
          longitude: row.longitude,
          country: row.country,
          region: row.region,
          bookingDates: dates,
          replace: true,
        },
      );
    },
    [getListingsByCity, mergeRemoteListings, navigation],
  );

  const typing = query.trim().length >= 2;

  const locationRow = (
    <View>
      <Pressable accessibilityRole="button" onPress={openCurrentLocation} style={styles.locationRow}>
        <View style={[styles.tile, { backgroundColor: palette.mint }]}>
          <LocateGlyph color={palette.teal} />
        </View>
        <Text style={[styles.locationLabel, { color: palette.teal }]}>Current location</Text>
      </Pressable>
      {locationError ? (
        <Text style={[styles.locationError, { color: colors.textSecondary }]}>{locationError}</Text>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon="close" onPress={() => navigation.goBack()} accessibilityLabel="Close" />
        <Text style={[styles.title, { color: colors.text }]}>Where to?</Text>
        <View style={styles.headerSpacer} />
      </View>
      <ScrollView
        style={styles.bodyScroll}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="none"
      >
        <GooglePlacesAutocompleteField
          autoFocus
          placeholder="City, airport, address or hotel"
          placeholderTextColor={colors.textTertiary}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onReady={(api) => {
            places.current = api;
          }}
          onPlaceSelected={({ selection }) => openPlace({ selection })}
          onManualSubmit={(text) => openPlace({ typed: text })}
          biasLatitude={bias?.latitude}
          biasLongitude={bias?.longitude}
          renderLeftButton={() => (
            <View style={styles.fieldIcon}>
              <SearchGlyph color={palette.teal} />
            </View>
          )}
          renderRightButton={
            query
              ? () => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Clear"
                    onPress={() => places.current?.clear()}
                    style={[styles.clear, { backgroundColor: colors.separator }]}
                  >
                    <Text style={[styles.clearMark, { color: colors.textSecondary }]}>×</Text>
                  </Pressable>
                )
              : undefined
          }
          renderHeaderComponent={() =>
            typing ? (
              <View>
                {locationRow}
                <Text style={[styles.section, { color: colors.textSecondary, marginTop: 18 }]}>
                  Suggestions
                </Text>
              </View>
            ) : null
          }
          renderRow={(row, index) => {
            const main = row?.structured_formatting?.main_text || row?.description || '';
            const secondary = row?.structured_formatting?.secondary_text || '';
            const airport = Array.isArray(row?.types) && row.types.includes('airport');
            return (
              <View
                style={[
                  styles.suggestion,
                  index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator },
                ]}
              >
                <View style={[styles.tile, { backgroundColor: colors.fill }]}>
                  {airport ? <PlaneGlyph color={colors.textSecondary} /> : <PinGlyph color={colors.textSecondary} />}
                </View>
                <View style={styles.suggestionText}>
                  <Text style={[styles.suggestionTitle, { color: colors.text }]} numberOfLines={1}>
                    {main}
                  </Text>
                  {secondary ? (
                    <Text style={[styles.suggestionSub, { color: colors.textSecondary }]} numberOfLines={1}>
                      {secondary}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          }}
          inputStyle={[
            styles.input,
            {
              backgroundColor: colors.fill,
              color: colors.text,
              borderColor: focused ? palette.teal : 'transparent',
            },
          ]}
          listViewStyle={styles.list}
          rowStyle={styles.listRow}
          separatorStyle={styles.listSeparator}
          containerStyle={styles.field}
        />

        {typing ? null : locationRow}

        <Modal visible={explainLocation} transparent animationType="fade" onRequestClose={() => setExplainLocation(false)}>
          <View style={styles.explainBackdrop}>
            <View style={[styles.explainCard, { backgroundColor: colors.surface }]}>
              <Text style={[styles.explainTitle, { color: colors.text }]}>See rides near you</Text>
              <Text style={[styles.suggestionSub, { color: colors.textSecondary }]}>
                Rent Your Ride uses your location to fill in where you are. You can also type a city.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={async () => {
                  await AsyncStorage.setItem(LOCATION_EXPLAINED, '1').catch(() => {});
                  setExplainLocation(false);
                  setLocationError('');
                  try {
                    const loc = await resolveCurrentLocationQuery();
                    if (!loc) {
                      setLocationError("Couldn't find your location — type a city instead.");
                      return;
                    }
                    if (loc.latitude && loc.longitude) setBias({ latitude: loc.latitude, longitude: loc.longitude });
                    navigation.navigate('CalendarScreen', {
                      mode: 'booking',
                      purpose: 'search',
                      bookingDates: createDefaultBookingDates(),
                      bookingSessionKey: Date.now(),
                      searchContext: {
                        searchInput: loc.query,
                        explicitCity: loc.city,
                        latitude: loc.latitude,
                        longitude: loc.longitude,
                        country: loc.country,
                        region: loc.region,
                        label: formatLocationLabel(loc.city || loc.query),
                      },
                    });
                  } catch {
                    setLocationError("Couldn't find your location — type a city instead.");
                  }
                }}
                style={[styles.explainButton, { backgroundColor: palette.teal }]}
              >
                <Text style={styles.explainLabel}>Continue</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={async () => {
                  await AsyncStorage.setItem(LOCATION_EXPLAINED, '1').catch(() => {});
                  setExplainLocation(false);
                }}
              >
                <Text style={[styles.suggestionTitle, { color: colors.textSecondary, textAlign: 'center' }]}>Not now</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
        {recents.length ? (
          <View>
            <Text style={[styles.section, { color: colors.textSecondary }]}>Recent searches</Text>
            {recents.map((row, index) => (
              <Pressable
                key={`${row.city}|${row.query}|${index}`}
                accessibilityRole="button"
                onPress={() => openRecent(row)}
                style={[styles.suggestion, index > 0 && { borderTopWidth: 1, borderTopColor: colors.separator }]}
              >
                <View style={[styles.tile, { backgroundColor: colors.fill }]}>
                  <ClockGlyph color={colors.textSecondary} />
                </View>
                <View style={styles.suggestionText}>
                  <Text style={[styles.suggestionTitle, { color: colors.text }]} numberOfLines={1}>
                    {row.label}
                  </Text>
                  <Text style={[styles.suggestionSub, { color: colors.textSecondary }]}>{dateLine(row.dates)}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { fontFamily: fonts.heavy, fontSize: 16 },
  headerSpacer: { width: 40 },
  bodyScroll: { flex: 1 },
  body: { paddingHorizontal: 20, paddingBottom: 40, gap: 18 },
  field: { zIndex: 2 },
  input: {
    flex: 1,
    height: 56,
    borderRadius: radius.field,
    borderWidth: 2,
    fontFamily: fonts.semibold,
    fontSize: 17,
    paddingHorizontal: 8,
    margin: 0,
  },
  fieldIcon: { justifyContent: 'center', paddingLeft: 14 },
  clear: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginRight: 14,
  },
  clearMark: { fontFamily: fonts.heavy, fontSize: 16, lineHeight: 18 },
  list: {
    position: 'relative',
    top: 0,
    maxHeight: 420,
    borderWidth: 0,
    backgroundColor: 'transparent',
    elevation: 0,
  },
  listRow: { padding: 0, backgroundColor: 'transparent' },
  listSeparator: { height: 0 },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  locationLabel: { fontFamily: fonts.heavy, fontSize: 16 },
  locationError: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18, marginTop: 8, marginLeft: 50 },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { fontFamily: fonts.heavy, fontSize: 13, paddingHorizontal: 4, paddingBottom: 2 },
  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 13,
    paddingHorizontal: 4,
  },
  suggestionText: { flex: 1 },
  suggestionTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  suggestionSub: { fontFamily: fonts.semibold, fontSize: 13 },
  explainBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(14, 38, 43, 0.45)',
    justifyContent: 'flex-end',
    padding: 16,
  },
  explainCard: { borderRadius: 28, padding: 20, gap: 12 },
  explainTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  explainButton: { borderRadius: 999, minHeight: 52, alignItems: 'center', justifyContent: 'center' },
  explainLabel: { fontFamily: fonts.heavy, fontSize: 17, color: palette.white },
});
