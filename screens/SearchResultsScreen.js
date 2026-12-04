import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { uiScale } from '../utils/uiScale';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  Modal,
  Pressable,
  Animated,
  TextInput,
  Switch,
  PanResponder,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { Svg, Path } from 'react-native-svg';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { useFavorites } from '../context/FavoritesContext';
import { useAuth } from '../context/AuthContext';
import { askForAccount } from '../utils/guestIntent';
import { useListings } from '../context/ListingsContext';
import RideCard from '../components/ui/RideCard';
import StateArt from '../components/states/StateArt';
import { ResultsLoadingCards } from '../components/home/HomeLoadingStrips';
import InstantBolt from '../components/ui/InstantBolt';
import IconButton from '../components/ui/IconButton';
import Chip from '../components/ui/Chip';
import ResultsFiltersSheet from '../components/ResultsFiltersSheet';
import ResultsMap from '../components/ResultsMap';
import { fonts, palette, radius, shadow, useThemeColors } from '../constants/theme';
import {
  formatListingVehicleType,
  getListingDistanceFromOrigin,
} from '../utils/listingCardMeta';
import GooglePlacesAutocompleteField from '../components/GooglePlacesAutocompleteField';
import { resolveCurrentLocationQueryWithAlert, getCurrentCoordinates } from '../utils/currentLocation';
import { formatLocationLabel, resolveSearchCity, isMarketplaceListing } from '../utils/searchLocation';
import { formatSearchPlaceLabel } from '../utils/formatSearchPlaceLabel';
import { extractProvinceCode } from '../utils/approximateLocation';
import { searchListings } from '../services/listingsApi';
import {
  createDefaultBookingDates,
  formatSearchDateRangeShort,
  formatSearchDatesDetail,
} from '../utils/bookingDatesDefaults';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const scale = uiScale;
const TAB_BAR_HEIGHT = 78 * scale;
// Min height for Filters scroll content so the whole sheet area is scrollable
const REFINE_SCROLL_CONTENT_MIN_HEIGHT = screenHeight * 0.55;
// Car feature card size (same formula as DescribeYourRideScreen: 3 cols, padding 20*scale each side, 2 gaps 12*scale)
const REFINE_CAR_FEATURE_CARD_SIZE = (screenWidth - 40 * scale - 2 * 12 * scale) / 3;
const PRICE_THUMB_SIZE = 18;
const PRICE_MAX_VALUE = 199; // matches C$0 - C$199+/DAY label

const DEFAULT_BOOKING_DATES = createDefaultBookingDates();
const DISTANCE_VALUES = [50, 100, 250, 500, 1000, 'prov', 'national'];
const SEARCH_PANEL_HEIGHT = 560;
const SORT_OPTIONS = ['Relevance', 'Price low to high', 'Price high to low', 'Distance'];
const VEHICLE_TYPE_OPTIONS = [
  { label: 'CARS', icon: require('../assets/icons/car3.png') },
  { label: 'SUVS', icon: require('../assets/icons/jeep.png') },
  { label: 'PICKUP', icon: require('../assets/icons/pickupCar.png') },
  { label: 'VAN', icon: require('../assets/icons/van1.png') },
  { label: 'COMMERCIAL\nTRUCK', icon: require('../assets/icons/truck.png') },
  { label: 'MOTORHOME', icon: require('../assets/icons/rv.png') },
  { label: 'MOPEDS\nAND MOTORCYCLES', icon: require('../assets/icons/Scooter.png') },
  { label: 'BUSES', icon: require('../assets/icons/Bus.png') },
];
const CAR_FEATURES_LIST = [
  { key: 'navigation', label: 'NAVIGATION', icon: require('../assets/icons/gps.png') },
  { key: 'bluetooth', label: 'BLUETOOTH', icon: require('../assets/icons/bluetooth.png') },
  { key: 'backUpCamera', label: 'BACK UP CAMERA', icon: require('../assets/icons/record.png') },
  { key: 'heatedSeats', label: 'HEATED SEATS', icon: require('../assets/icons/heat.png') },
  { key: 'snowTires', label: 'SNOW TIRES', icon: require('../assets/icons/tire.png') },
  { key: 'allWheelDrive', label: 'ALL-WHEEL DRIVE', icon: require('../assets/icons/chassis.png') },
  { key: 'remoteStart', label: 'REMOTE START', icon: require('../assets/icons/controller.png') },
  { key: 'audioInput', label: 'AUDIO INPUT', icon: require('../assets/icons/audioJack.png') },
  { key: 'usb', label: 'USB', icon: require('../assets/icons/usb.png') },
  { key: 'petFriendly', label: 'PET FRIENDLY', icon: require('../assets/icons/medal1.png') },
  { key: 'convertible', label: 'CONVERTIBLE', icon: require('../assets/icons/cabriolet.png') },
  { key: 'sunroof', label: 'SUNROOF', icon: require('../assets/icons/sunroof.png') },
];
const COLOR_OPTIONS = [
  { name: 'White', value: '#FFFFFF' },
  { name: 'Black', value: '#000000' },
  { name: 'Gray', value: '#808080' },
  { name: 'Silver', value: '#C0C0C0' },
  { name: 'Blue', value: '#0066CC' },
  { name: 'Red', value: '#DC143C' },
  { name: 'Brown', value: '#8B4513' },
  { name: 'Beige', value: '#D8C3A5' },
  { name: 'Green', value: '#228B22' },
  { name: 'Gold', value: '#FFD700' },
  { name: 'Yellow', value: '#FFE135' },
  { name: 'Orange', value: '#FF8C00' },
  { name: 'Purple', value: '#800080' },
  { name: 'Pink', value: '#FF69B4' },
  { name: 'Burgundy', value: '#800020' },
];

const TYPE_MATCH = {
  CARS: ['Car', 'Sedan'],
  SUVS: ['SUV'],
  PICKUP: ['Pickup'],
  VAN: ['Van'],
  'COMMERCIAL\nTRUCK': ['Truck'],
  MOTORHOME: ['Motorhome'],
  'MOPEDS\nAND MOTORCYCLES': ['Motorcycle'],
  BUSES: ['Bus'],
};

const VEHICLE_SHORT = {
  CARS: 'Cars',
  SUVS: 'SUVs',
  PICKUP: 'Pickups',
  VAN: 'Vans',
  'COMMERCIAL\nTRUCK': 'Trucks',
  MOTORHOME: 'Motorhomes',
  'MOPEDS\nAND MOTORCYCLES': 'Motorcycles',
  BUSES: 'Buses',
};

const FEATURE_SHORT = {
  navigation: 'Navigation',
  remoteStart: 'Remote start',
  backUpCamera: 'Back-up camera',
  audioInput: 'Audio input',
  usb: 'USB',
  bluetooth: 'Bluetooth',
  petFriendly: 'Pet friendly',
  convertible: 'Convertible',
  sunroof: 'Sunroof',
  heatedSeats: 'Heated seats',
  snowTires: 'Snow tires',
  allWheelDrive: 'All-wheel drive',
};

function hasListingPhoto(listing) {
  if (listing?.coverPhotoUrl || listing?.photoUrl) return true;
  const photos = listing?.photos;
  if (!Array.isArray(photos)) return false;
  return photos.some((photo) => {
    if (typeof photo === 'string') return photo.trim().length > 0;
    if (photo?.type === 'video') return false;
    return Boolean(photo?.uri || photo?.url);
  });
}

function listingField(listing, keys) {
  const sources = [listing?.vehicleData, listing];
  for (const source of sources) {
    if (!source || typeof source !== 'object') continue;
    for (const key of keys) {
      const value = source[key];
      if (value == null) continue;
      const text = String(value).trim();
      if (text) return text;
    }
  }
  return '';
}

function uniqueListingValues(listings, pick) {
  const values = new Set();
  listings.forEach((listing) => {
    const value = pick(listing);
    if (value) values.add(value);
  });
  return [...values].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function displayVehicleName(value) {
  const text = String(value || '').trim();
  if (!text || text !== text.toUpperCase()) return text;
  return text.toLowerCase().replace(/(^|[^a-z0-9])([a-z0-9]+)/g, (match, sep, word) => {
    if (word.length <= 3) return sep + word.toUpperCase();
    return sep + word.charAt(0).toUpperCase() + word.slice(1);
  });
}

function listingCatalog(listings) {
  const makes = new Map();
  listings.forEach((listing) => {
    const make = listingField(listing, ['make']);
    if (!make) return;
    const key = make.toLowerCase();
    if (!makes.has(key)) makes.set(key, { key, name: displayVehicleName(make), count: 0, models: new Map() });
    const row = makes.get(key);
    row.count += 1;
    const model = listingField(listing, ['model']);
    if (!model) return;
    const modelKey = model.toLowerCase();
    if (!row.models.has(modelKey)) {
      row.models.set(modelKey, { key: modelKey, name: displayVehicleName(model), count: 0 });
    }
    row.models.get(modelKey).count += 1;
  });
  return [...makes.values()]
    .map((make) => ({
      ...make,
      models: [...make.models.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function fuelKey(value) {
  const text = String(value || '').trim().toLowerCase();
  if (text === 'electricity' || text === 'electric') return 'electric';
  if (text === 'plug-in hybrid' || text === 'plugin hybrid' || text === 'plug in hybrid') return 'plug-in hybrid';
  return text;
}

function transmissionKey(value) {
  const text = String(value || '').trim().toLowerCase();
  if (text.includes('manual')) return 'manual';
  if (text.includes('auto')) return 'automatic';
  return text;
}

function includedKm(listing) {
  const raw = listing?.dailyKm ?? listing?.vehicleData?.dailyKm;
  if (raw == null || String(raw).trim() === '') return null;
  const text = String(raw).toLowerCase();
  if (text.includes('unlimited')) return Infinity;
  const amount = parseFloat(text.replace(/[^0-9.]/g, ''));
  return Number.isFinite(amount) ? amount : null;
}

function listingColorName(listing) {
  return String(listing?.color || listing?.colour || listing?.vehicleData?.color || listing?.vehicleData?.colour || '')
    .trim()
    .toLowerCase();
}

export default function SearchResultsScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { city = '', listings: initialRouteListings = [], country } = route.params || {};
  const { getListingsByCity, mergeRemoteListings } = useListings();
  const [selectedCity, setSelectedCity] = useState(city);
  const [currentListings, setCurrentListings] = useState(() => {
    if (Array.isArray(initialRouteListings) && initialRouteListings.length > 0) {
      return initialRouteListings.filter(isMarketplaceListing);
    }
    const key = (city || '').trim();
    return key ? getListingsByCity(key).filter(isMarketplaceListing) : [];
  });
  const [searching, setSearching] = useState(() => currentListings.length === 0);
  const useMiles = country === 'US' || country === 'USA' || country === 'United States';
  const [searchBookingDates, setSearchBookingDates] = useState(
    () => route.params?.bookingDates || DEFAULT_BOOKING_DATES,
  );
  const openingListing = useRef(false);
  const [searchOrigin, setSearchOrigin] = useState(() => {
    const lat = Number(route.params?.latitude);
    const lon = Number(route.params?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { latitude: lat, longitude: lon };
    }
    return null;
  });
  const [dateRange, setDateRange] = useState(() => formatSearchDateRangeShort(DEFAULT_BOOKING_DATES));
  const [datesDetailText, setDatesDetailText] = useState(() => formatSearchDatesDetail(DEFAULT_BOOKING_DATES));
  const [searchPanelVisible, setSearchPanelVisible] = useState(false);
  const [resultsView, setResultsView] = useState('list');
  const areaSearchRef = useRef(null);
  const cityKeyRef = useRef(city);
  const [refineModalVisible, setRefineModalVisible] = useState(false);
  const [selectedDistance, setSelectedDistance] = useState(500);
  const panelSlide = useRef(new Animated.Value(-SEARCH_PANEL_HEIGHT)).current;
  const [editingCity, setEditingCity] = useState(false);
  const [whereInput, setWhereInput] = useState(selectedCity ?? '');
  const [selectedCountry, setSelectedCountry] = useState(
    typeof country === 'string' ? country : '',
  );
  const regionParam =
    (typeof route.params?.region === 'string' && route.params.region) ||
    (typeof route.params?.province === 'string' && route.params.province) ||
    '';
  const placeLabel = (nextCity, nextCountry, nextRegion, nextQuery) => {
    const code = extractProvinceCode(nextRegion);
    return formatSearchPlaceLabel({
      city: nextCity,
      country: nextCountry,
      region: code || nextRegion,
      query: nextCity ? '' : nextQuery,
    });
  };
  const [locationLabel, setLocationLabel] = useState(() =>
    placeLabel(
      city,
      typeof country === 'string' ? country : '',
      regionParam,
      typeof route.params?.locationQuery === 'string' ? route.params.locationQuery : city,
    ),
  );
  const [deliveryEnabled, setDeliveryEnabled] = useState(false);
  const [instantEnabled, setInstantEnabled] = useState(false);
  const [priceMin, setPriceMin] = useState(0);
  const [priceMax, setPriceMax] = useState(1);
  const [priceTrackWidth, setPriceTrackWidth] = useState(0);
  const [sortOpen, setSortOpen] = useState(false);
  const [sortBy, setSortBy] = useState(SORT_OPTIONS[0]);
  const [selectedVehicleTypes, setSelectedVehicleTypes] = useState([]);
  const [selectedColor, setSelectedColor] = useState(null);
  const [selectedMake, setSelectedMake] = useState(null);
  const [selectedModel, setSelectedModel] = useState(null);
  const [yearFrom, setYearFromState] = useState(null);
  const [yearTo, setYearToState] = useState(null);
  const [selectedFuel, setSelectedFuel] = useState(null);
  const [selectedTransmission, setSelectedTransmission] = useState(null);
  const [selectedCarFeatures, setSelectedCarFeatures] = useState(new Set());
  const [kmChoice, setKmChoice] = useState(null);
  const whereLabel = locationLabel;
  const { user } = useAuth();
  const { isFavorited, toggleFavorite } = useFavorites();
  const onToggleFavorite = (listing) => {
    if (!user) {
      askForAccount('save', {
        kind: 'listing',
        listing,
        bookingDates: searchBookingDates,
        action: 'favorite',
      });
      return;
    }
    toggleFavorite(listing);
  };

  const getDistanceLabel = (val) => {
    if (val === 'prov') return useMiles ? 'My state' : 'My province';
    if (val === 'national') return useMiles ? 'All of the US' : 'All of Canada';
    const amount = Number(val).toLocaleString();
    return useMiles ? `${amount} mi` : `${amount} km`;
  };

  const setYearFrom = (value) => {
    setYearFromState(value);
    if (value && yearTo && Number(value) > Number(yearTo)) setYearToState(value);
  };

  const setYearTo = (value) => {
    setYearToState(value);
    if (value && yearFrom && Number(value) < Number(yearFrom)) setYearFromState(value);
  };

  const toggleCarFeature = (key) => {
    setSelectedCarFeatures((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const currentMinPrice = Math.round(priceMin * PRICE_MAX_VALUE);
  const currentMaxPrice = Math.round(priceMax * PRICE_MAX_VALUE);

  const [sliderDragging, setSliderDragging] = useState(false);
  const priceMinStart = useRef(0);
  const priceMaxStart = useRef(1);
  const sliderNow = useRef({
    priceMin: 0,
    priceMax: 1,
    priceWidth: 0,
  });
  sliderNow.current.priceMin = priceMin;
  sliderNow.current.priceMax = priceMax;
  sliderNow.current.priceWidth = priceTrackWidth;

  const clamp01 = (val) => {
    if (val < 0) return 0;
    if (val > 1) return 1;
    return val;
  };

  const thumbTravel = (width) => Math.max(width - 22, 1);

  const minThumbResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        priceMinStart.current = sliderNow.current.priceMin;
        setSliderDragging(true);
      },
      onPanResponderMove: (_, gesture) => {
        const delta = gesture.dx / thumbTravel(sliderNow.current.priceWidth);
        let next = clamp01(priceMinStart.current + delta);
        const cap = sliderNow.current.priceMax - 0.02;
        if (next > cap) next = Math.max(cap, 0);
        setPriceMin(next);
      },
      onPanResponderRelease: () => setSliderDragging(false),
      onPanResponderTerminate: () => setSliderDragging(false),
    })
  ).current;

  const maxThumbResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        priceMaxStart.current = sliderNow.current.priceMax;
        setSliderDragging(true);
      },
      onPanResponderMove: (_, gesture) => {
        const delta = gesture.dx / thumbTravel(sliderNow.current.priceWidth);
        let next = clamp01(priceMaxStart.current + delta);
        const floor = sliderNow.current.priceMin + 0.02;
        if (next < floor) next = Math.min(floor, 1);
        setPriceMax(next);
      },
      onPanResponderRelease: () => setSliderDragging(false),
      onPanResponderTerminate: () => setSliderDragging(false),
    })
  ).current;

  const openSearchPanel = () => {
    setSearchPanelVisible(true);
    Animated.spring(panelSlide, {
      toValue: 0,
      useNativeDriver: true,
      tension: 65,
      friction: 11,
    }).start();
  };

  const closeSearchPanel = () => {
    setSearchPanelVisible(false);
    Animated.timing(panelSlide, {
      toValue: -SEARCH_PANEL_HEIGHT,
      duration: 200,
      useNativeDriver: true,
    }).start();
  };

  const handleSearch = () => {
    closeSearchPanel();
  };

  useEffect(() => {
    setSelectedCity(city);
    const nextCountry = typeof country === 'string' ? country : '';
    setSelectedCountry(nextCountry);
    const nextRegion =
      (typeof route.params?.region === 'string' && route.params.region) ||
      (typeof route.params?.province === 'string' && route.params.province) ||
      '';
    setLocationLabel(
      placeLabel(
        city,
        nextCountry,
        nextRegion,
        typeof route.params?.locationQuery === 'string' ? route.params.locationQuery : city,
      ),
    );
  }, [city, country, route.params?.locationQuery, route.params?.province, route.params?.region]);

  useEffect(() => {
    if (cityKeyRef.current === selectedCity) return;
    cityKeyRef.current = selectedCity;
    areaSearchRef.current = null;
  }, [selectedCity]);

  // Prefer fresh route/search API results — never replace with stale AsyncStorage catalog alone.
  const refreshSearch = useCallback(
    async (cityKey, routeListings) => {
      const hasRows = Array.isArray(routeListings) && routeListings.length > 0;
      if (!hasRows) setSearching(true);
      const area = areaSearchRef.current;
      const dateQuery = searchBookingDates?.start != null && searchBookingDates?.end != null
        ? { start: searchBookingDates.start, end: searchBookingDates.end }
        : {};
      try {
        if (area) {
          try {
            const remote = await searchListings({ ...area, ...dateQuery });
            if (Array.isArray(remote)) {
              mergeRemoteListings(remote);
              setCurrentListings(remote.filter(isMarketplaceListing));
            }
          } catch (_) {
            /* offline */
          }
          return;
        }
        const key = (cityKey || '').trim();
        if (!key) return;
        if (hasRows) {
          setCurrentListings(routeListings.filter(isMarketplaceListing));
        }
        try {
          const remote = await searchListings({ city: key, ...dateQuery });
          if (Array.isArray(remote)) {
            mergeRemoteListings(remote);
            setCurrentListings(remote.filter(isMarketplaceListing));
            return;
          }
        } catch (_) {
          /* offline */
        }
        if (!hasRows) {
          setCurrentListings(getListingsByCity(key).filter(isMarketplaceListing));
        }
      } finally {
        setSearching(false);
      }
    },
    [getListingsByCity, mergeRemoteListings, searchBookingDates],
  );

  useEffect(() => {
    refreshSearch(selectedCity, initialRouteListings);
  }, [selectedCity, initialRouteListings, refreshSearch]);

  useFocusEffect(
    useCallback(() => {
      refreshSearch(selectedCity, route.params?.listings);
    }, [selectedCity, route.params?.listings, refreshSearch]),
  );

  const searchThisArea = useCallback(
    async ({ latitude, longitude, radiusKm }) => {
      const query = {
        latitude,
        longitude,
        radiusKm,
        ...(searchBookingDates?.start != null && searchBookingDates?.end != null
          ? { start: searchBookingDates.start, end: searchBookingDates.end }
          : {}),
      };
      areaSearchRef.current = query;
      setSearchOrigin({ latitude, longitude });
      setSearching(true);
      try {
        const remote = await searchListings(query);
        if (Array.isArray(remote)) {
          mergeRemoteListings(remote);
          setCurrentListings(remote.filter(isMarketplaceListing));
        }
      } finally {
        setSearching(false);
      }
    },
    [mergeRemoteListings, searchBookingDates],
  );

  const openListing = useCallback((listing) => {
    if (openingListing.current) return;
    openingListing.current = true;
    navigation.navigate('VehicleDetailScreen', { listing, bookingDates: searchBookingDates });
    setTimeout(() => { openingListing.current = false; }, 800);
  }, [navigation, searchBookingDates]);

  const openWhereEdit = () => {
    setWhereInput(selectedCity ?? '');
    setEditingCity(true);
  };

  const handleCityNext = () => {
    const raw = (whereInput ?? '').trim();
    const nextCity = raw.includes(',') ? raw.split(',')[0].trim() : raw || selectedCity;
    setSelectedCity(nextCity);
    setLocationLabel(
      formatSearchPlaceLabel({
        city: nextCity,
        country: selectedCountry,
        query: raw || nextCity,
      }),
    );
    closeSearchPanel();
    setEditingCity(false);
  };

  const handleUseCurrentLocation = async () => {
    const loc = await resolveCurrentLocationQueryWithAlert();
    if (!loc) return;
    const { city: nextCity, query } = resolveSearchCity({
      city: loc.city,
      query: loc.query,
      country: loc.country,
    });
    setWhereInput(query || loc.query);
    setSelectedCity(nextCity || formatLocationLabel(loc.query));
    setSelectedCountry(loc.country || '');
    setLocationLabel(
      formatSearchPlaceLabel({
        city: nextCity || loc.city,
        country: loc.country,
        region: loc.region,
        query: query || loc.query,
      }),
    );
    if (Number.isFinite(loc.latitude) && Number.isFinite(loc.longitude)) {
      setSearchOrigin({ latitude: loc.latitude, longitude: loc.longitude });
    }
    setEditingCity(false);
    closeSearchPanel();
  };

  useEffect(() => {
    const lat = Number(route.params?.latitude);
    const lon = Number(route.params?.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      setSearchOrigin({ latitude: lat, longitude: lon });
    }
  }, [route.params?.latitude, route.params?.longitude]);

  // If search has no coords yet, try device location quietly for distance labels.
  useEffect(() => {
    if (searchOrigin) return undefined;
    let cancelled = false;
    (async () => {
      try {
        const coords = await getCurrentCoordinates();
        if (!cancelled && coords) setSearchOrigin(coords);
      } catch (_) {
        /* permission denied — hide distance */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchOrigin]);

  useEffect(() => {
    const bookingDates = route.params?.bookingDates;
    if (!bookingDates || typeof bookingDates !== 'object') return;
    if (bookingDates.start == null || bookingDates.end == null) return;
    setSearchBookingDates(bookingDates);
    setDateRange(formatSearchDateRangeShort(bookingDates));
    setDatesDetailText(formatSearchDatesDetail(bookingDates));
    navigation.setParams({ bookingDates: undefined });
  }, [navigation, route.params?.bookingDates]);

  const visibleListings = useMemo(() => {
    const minPrice = Math.round(priceMin * PRICE_MAX_VALUE);
    const maxPrice = Math.round(priceMax * PRICE_MAX_VALUE);
    let rows = currentListings.filter((listing) => {
      if (instantEnabled && !listing?.instantBooking) return false;
      if (deliveryEnabled && !(Number(listing?.deliveryPrice) > 0)) return false;
      const price = Number(listing?.pricePerDay) || 0;
      if (price < minPrice) return false;
      if (priceMax < 1 && price > maxPrice) return false;
      if (selectedVehicleTypes.length && !selectedVehicleTypes.some((label) => {
        const allowed = TYPE_MATCH[label] || [];
        return allowed.includes(formatListingVehicleType(listing));
      })) return false;
      if (selectedCarFeatures.size) {
        const have = new Set(Array.isArray(listing?.carFeatures) ? listing.carFeatures : []);
        for (const key of selectedCarFeatures) {
          if (!have.has(key)) return false;
        }
      }
      if (selectedColor && !listingColorName(listing).includes(selectedColor.toLowerCase())) return false;
      if (selectedMake && listingField(listing, ['make']).toLowerCase() !== selectedMake) return false;
      if (selectedModel && listingField(listing, ['model']).toLowerCase() !== selectedModel) return false;
      const year = Number(listingField(listing, ['year']));
      if (yearFrom && (!Number.isFinite(year) || year < Number(yearFrom))) return false;
      if (yearTo && (!Number.isFinite(year) || year > Number(yearTo))) return false;
      if (selectedFuel && fuelKey(listingField(listing, ['fuelType', 'fuel'])) !== selectedFuel) return false;
      if (selectedTransmission && transmissionKey(listingField(listing, ['transmission', 'transmissionType'])) !== selectedTransmission) return false;
      if (typeof selectedDistance === 'number' && searchOrigin) {
        const km = getListingDistanceFromOrigin(listing, searchOrigin);
        if (km != null && km > selectedDistance) return false;
      }
      if (kmChoice === 'unlimited') {
        if (includedKm(listing) !== Infinity) return false;
      } else if (typeof kmChoice === 'number') {
        const included = includedKm(listing);
        if (included == null || included < kmChoice) return false;
      }
      return true;
    });
    if (sortBy === 'Relevance') {
      const withPhoto = [];
      const withoutPhoto = [];
      rows.forEach((listing) => (hasListingPhoto(listing) ? withPhoto : withoutPhoto).push(listing));
      rows = [...withPhoto, ...withoutPhoto];
    } else if (sortBy === 'Price low to high') {
      rows = [...rows].sort((a, b) => (Number(a?.pricePerDay) || 0) - (Number(b?.pricePerDay) || 0));
    } else if (sortBy === 'Price high to low') {
      rows = [...rows].sort((a, b) => (Number(b?.pricePerDay) || 0) - (Number(a?.pricePerDay) || 0));
    } else if (sortBy === 'Distance') {
      rows = [...rows].sort((a, b) => {
        const left = getListingDistanceFromOrigin(a, searchOrigin);
        const right = getListingDistanceFromOrigin(b, searchOrigin);
        if (left == null) return 1;
        if (right == null) return -1;
        return left - right;
      });
    }
    return rows;
  }, [
    currentListings,
    instantEnabled,
    deliveryEnabled,
    priceMin,
    priceMax,
    selectedVehicleTypes,
    selectedCarFeatures,
    selectedColor,
    selectedMake,
    selectedModel,
    yearFrom,
    yearTo,
    selectedFuel,
    selectedTransmission,
    selectedDistance,
    searchOrigin,
    kmChoice,
    sortBy,
  ]);

  const priceHistogram = useMemo(() => {
    const buckets = Array(16).fill(0);
    currentListings.forEach((listing) => {
      const price = Number(listing?.pricePerDay) || 0;
      const index = Math.max(0, Math.min(15, Math.floor((price / PRICE_MAX_VALUE) * 16)));
      buckets[index] += 1;
    });
    const peak = Math.max(1, ...buckets);
    const priced = currentListings.filter((listing) => Number(listing?.pricePerDay) > 0).length;
    return { bars: buckets.map((count) => count / peak), show: priced >= 10 };
  }, [currentListings]);

  const rideCatalog = useMemo(() => listingCatalog(currentListings), [currentListings]);
  const yearChoices = useMemo(
    () => uniqueListingValues(currentListings, (listing) => listingField(listing, ['year'])),
    [currentListings],
  );
  const hasFuel = useMemo(
    () => currentListings.some((listing) => fuelKey(listingField(listing, ['fuelType', 'fuel']))),
    [currentListings],
  );
  const hasTransmission = useMemo(
    () => currentListings.some((listing) => transmissionKey(listingField(listing, ['transmission', 'transmissionType']))),
    [currentListings],
  );

  const activeFilterCount = [
    instantEnabled,
    deliveryEnabled,
    priceMin > 0 || priceMax < 1,
    selectedVehicleTypes.length > 0,
    selectedCarFeatures.size > 0,
    Boolean(selectedColor),
    Boolean(selectedMake),
    Boolean(selectedModel),
    Boolean(yearFrom || yearTo),
    Boolean(selectedFuel),
    Boolean(selectedTransmission),
    selectedDistance !== 500,
    kmChoice != null,
    sortBy !== SORT_OPTIONS[0],
  ].filter(Boolean).length;

  const clearFilters = () => {
    setSortBy(SORT_OPTIONS[0]);
    setDeliveryEnabled(false);
    setInstantEnabled(false);
    setPriceMin(0);
    setPriceMax(1);
    setSelectedVehicleTypes([]);
    setSelectedCarFeatures(new Set());
    setSelectedColor(null);
    setSelectedMake(null);
    setSelectedModel(null);
    setYearFromState(null);
    setYearToState(null);
    setSelectedFuel(null);
    setSelectedTransmission(null);
    setSelectedDistance(500);
    setKmChoice(null);
  };

  const openDates = () => {
    navigation.navigate('CalendarScreen', {
      mode: 'booking',
      returnTo: 'SearchResultsScreen',
      bookingDates: searchBookingDates,
      bookingSessionKey: Date.now(),
    });
  };

  const pillDates = `${String(dateRange).replace(' - ', ' –')}${
    searchBookingDates?.startTime ? ` · ${searchBookingDates.startTime}` : ''
  }`;

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <IconButton icon="back" onPress={() => navigation.goBack()} accessibilityLabel="Back" />
        <Pressable
          accessibilityRole="button"
          onPress={openDates}
          style={[
            styles.searchPill,
            shadow.pill,
            { backgroundColor: colors.surface, borderColor: colors.separator },
          ]}
        >
          <Text style={[styles.searchLocation, { color: colors.text }]} numberOfLines={1}>{locationLabel}</Text>
          <Text style={[styles.dateText, { color: colors.textSecondary }]} numberOfLines={1}>{pillDates}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filters"
          onPress={() => setRefineModalVisible(true)}
          style={[styles.filterButton, { backgroundColor: colors.fill }]}
        >
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Path d="M4 7h16M7 12h10M10 17h4" stroke={colors.text} strokeWidth={2} strokeLinecap="round" />
          </Svg>
          {activeFilterCount > 0 ? (
            <View style={styles.filterBadge}>
              <Text style={styles.filterBadgeText}>{activeFilterCount}</Text>
            </View>
          ) : null}
        </Pressable>
      </View>
      <ScrollView
        horizontal
        style={styles.quickRow}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.quickChips}
      >
        <Chip
          label="Instant book"
          selected={instantEnabled}
          onPress={() => setInstantEnabled((on) => !on)}
          icon={<InstantBolt size={16} />}
        />
        <Chip label="Delivery" selected={deliveryEnabled} onPress={() => setDeliveryEnabled((on) => !on)} />
        <Chip
          label="SUV"
          selected={selectedVehicleTypes.includes('SUVS')}
          onPress={() =>
            setSelectedVehicleTypes((prev) =>
              prev.includes('SUVS') ? prev.filter((item) => item !== 'SUVS') : [...prev, 'SUVS'],
            )
          }
        />
        <Chip
          label="Under $60"
          selected={priceMax < 1 && Math.round(priceMax * PRICE_MAX_VALUE) <= 60}
          onPress={() => {
            const under = priceMax < 1 && Math.round(priceMax * PRICE_MAX_VALUE) <= 60;
            setPriceMax(under ? 1 : 60 / PRICE_MAX_VALUE);
            if (!under) setPriceMin(0);
          }}
        />
        <Chip
          label="Pet friendly"
          selected={selectedCarFeatures.has('petFriendly')}
          onPress={() => toggleCarFeature('petFriendly')}
        />
      </ScrollView>
      {resultsView === 'list' ? (
      <Text style={[styles.resultCount, { color: colors.textSecondary }]}>
        {`${visibleListings.length} ride${visibleListings.length === 1 ? '' : 's'} · prices include all fees`}
      </Text>
      ) : null}

      <Modal visible={searchPanelVisible} transparent animationType="none">
        <Pressable style={styles.searchPanelBackdrop} onPress={closeSearchPanel}>
          <Animated.View
            style={[
              styles.searchPanel,
              {
                paddingTop: insets.top + 12,
                transform: [{ translateY: panelSlide }],
              },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <TouchableOpacity style={[styles.searchPanelBackBtn, { top: insets.top + 12 }]} onPress={closeSearchPanel}>
              <Svg width={24} height={24} viewBox="0 0 48 48" fill="none">
                <Path d="M31 8L17 24L31 40" stroke={COLORS.YELLOWISH_ORANGE} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
              </Svg>
            </TouchableOpacity>

            <ScrollView
              style={styles.searchPanelScroll}
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="always"
              keyboardDismissMode="on-drag"
              nestedScrollEnabled
            >
              <View style={styles.searchPanelSection}>
                <Text style={styles.searchPanelLabel}>WHERE</Text>
                {editingCity ? (
                  <View style={styles.whereEditBlock}>
                    <GooglePlacesAutocompleteField
                      placeholder="City, airport, address, or hotel"
                      biasLatitude={searchOrigin?.latitude}
                      biasLongitude={searchOrigin?.longitude}
                      onPlaceSelected={({ selection }) => {
                        setWhereInput(selection.query);
                        setSelectedCity(selection.city || selection.query.split(',')[0].trim());
                        setSelectedCountry(selection.country || '');
                        setLocationLabel(
                          formatSearchPlaceLabel({
                            city: selection.city,
                            country: selection.country,
                            region: selection.region || selection.province,
                            query: selection.query,
                          }),
                        );
                        if (
                          Number.isFinite(selection.latitude) &&
                          Number.isFinite(selection.longitude)
                        ) {
                          setSearchOrigin({
                            latitude: selection.latitude,
                            longitude: selection.longitude,
                          });
                        }
                        setEditingCity(false);
                        closeSearchPanel();
                      }}
                      containerStyle={{ marginTop: 8 }}
                      inputStyle={styles.inlineCityInput}
                    />
                    <TouchableOpacity onPress={handleCityNext} activeOpacity={0.85} style={styles.inlineCityNextBtn}>
                      <Text style={styles.inlineCityNextBtnText}>Save</Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.searchPanelRow}>
                    <Text style={styles.searchPanelValue} numberOfLines={1}>{whereLabel}</Text>
                    <TouchableOpacity onPress={openWhereEdit} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                      <Text style={styles.searchPanelEdit}>Edit</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
              <View style={styles.searchPanelDivider} />
              <View style={styles.searchPanelSection}>
                <Text style={styles.searchPanelLabel}>LOCATION</Text>
                <TouchableOpacity
                  style={styles.searchPanelRowRight}
                  onPress={handleUseCurrentLocation}
                  activeOpacity={0.85}
                >
                  <Image source={require('../assets/icons/currentLocationPin.png')} style={styles.searchPanelPin} resizeMode="contain" />
                  <Text style={styles.searchPanelCurrentLocation}>Current Location</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.searchPanelDivider} />
              <View style={styles.searchPanelSection}>
                <Text style={styles.searchPanelLabel}>DISTANCE</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.distanceScrollContent}>
                  {DISTANCE_VALUES.map((val) => (
                    <TouchableOpacity
                      key={String(val)}
                      style={[styles.distanceChip, selectedDistance === val && styles.distanceChipSelected]}
                      onPress={() => setSelectedDistance(val)}
                    >
                      <Text style={[styles.distanceChipText, selectedDistance === val && styles.distanceChipTextSelected]}>{getDistanceLabel(val)}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
              <View style={styles.searchPanelSection}>
                <Text style={styles.searchPanelLabel}>DATES</Text>
                <View style={styles.searchPanelRow}>
                  <Text style={styles.searchPanelValue}>{datesDetailText}</Text>
                  <TouchableOpacity
                    onPress={() => {
                      closeSearchPanel();
                      navigation.navigate('CalendarScreen', {
                        mode: 'booking',
                        returnTo: 'SearchResultsScreen',
                        bookingSessionKey: Date.now(),
                      });
                    }}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Text style={styles.searchPanelEdit}>Edit</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.searchPanelDivider} />
            </ScrollView>

            <TouchableOpacity style={styles.searchPanelSearchBtn} onPress={handleSearch} activeOpacity={0.85}>
              <Text style={styles.searchPanelSearchBtnText}>Search</Text>
            </TouchableOpacity>
          </Animated.View>
        </Pressable>
      </Modal>

      {/* AddressEntryModal removed; city edit is inline within the dropdown */}

      <ResultsFiltersSheet
        visible={refineModalVisible}
        onClose={() => setRefineModalVisible(false)}
        activeCount={activeFilterCount}
        city={selectedCity}
        sortBy={sortBy}
        setSortBy={setSortBy}
        currentMinPrice={currentMinPrice}
        currentMaxPrice={currentMaxPrice}
        scrollEnabled={!sliderDragging}
        priceMin={priceMin}
        priceMax={priceMax}
        priceTrackWidth={priceTrackWidth}
        setPriceTrackWidth={setPriceTrackWidth}
        minThumbResponder={minThumbResponder}
        maxThumbResponder={maxThumbResponder}
        histogram={priceHistogram.bars}
        showPriceChart={priceHistogram.show}
        distanceValues={DISTANCE_VALUES}
        selectedDistance={selectedDistance}
        setSelectedDistance={setSelectedDistance}
        distanceLabel={getDistanceLabel}
        deliveryEnabled={deliveryEnabled}
        setDeliveryEnabled={setDeliveryEnabled}
        instantEnabled={instantEnabled}
        setInstantEnabled={setInstantEnabled}
        vehicleTypes={VEHICLE_TYPE_OPTIONS.map((type) => ({ ...type, short: VEHICLE_SHORT[type.label] || type.label }))}
        selectedVehicleTypes={selectedVehicleTypes}
        onToggleVehicleType={(label) =>
          setSelectedVehicleTypes((prev) =>
            prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label],
          )
        }
        features={CAR_FEATURES_LIST.map((feature) => ({ ...feature, short: FEATURE_SHORT[feature.key] || feature.label }))}
        selectedCarFeatures={selectedCarFeatures}
        onToggleFeature={toggleCarFeature}
        makes={rideCatalog}
        selectedMake={selectedMake}
        setSelectedMake={setSelectedMake}
        selectedModel={selectedModel}
        setSelectedModel={setSelectedModel}
        yearOptions={yearChoices}
        yearFrom={yearFrom}
        yearTo={yearTo}
        setYearFrom={setYearFrom}
        setYearTo={setYearTo}
        hasMake={rideCatalog.length > 0}
        hasYear={yearChoices.length > 0}
        hasFuel={hasFuel}
        hasTransmission={hasTransmission}
        selectedFuel={selectedFuel}
        setSelectedFuel={setSelectedFuel}
        selectedTransmission={selectedTransmission}
        setSelectedTransmission={setSelectedTransmission}
        kmChoice={kmChoice}
        setKmChoice={setKmChoice}
        colorOptions={COLOR_OPTIONS}
        selectedColor={selectedColor}
        setSelectedColor={setSelectedColor}
        resultCount={visibleListings.length}
        onClear={clearFilters}
      />

      {resultsView === 'map' ? (
        <ResultsMap
          listings={visibleListings}
          bookingDates={searchBookingDates}
          searchOrigin={searchOrigin}
          isFavorited={isFavorited}
          onToggleFavorite={onToggleFavorite}
          onOpenListing={openListing}
          onSearchArea={searchThisArea}
          onShowList={() => setResultsView('list')}
          bottomOffset={26 + 64 + 8 + insets.bottom}
        />
      ) : (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 120 + insets.bottom, gap: 16 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {searching && currentListings.length === 0 ? (
          <ResultsLoadingCards />
        ) : currentListings.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No rides in this area yet</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>Try another city or check back later.</Text>
          </View>
        ) : visibleListings.length === 0 ? (
          <View style={styles.emptyState}>
            <StateArt name="search-outline" />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No rides match</Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              Try other dates or remove a filter.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={clearFilters}
              style={[styles.clearFilters, { backgroundColor: palette.teal }]}
            >
              <Text style={styles.clearFiltersLabel}>Clear filters</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={openDates}
              style={[styles.clearFilters, { backgroundColor: colors.fill }]}
            >
              <Text style={[styles.clearFiltersLabel, { color: colors.text }]}>Change dates</Text>
            </Pressable>
          </View>
        ) : (
          visibleListings.map((listing) => (
            <RideCard
              key={listing.id}
              listing={listing}
              size="full"
              bookingDates={searchBookingDates}
              searchOrigin={searchOrigin}
              onPress={() => openListing(listing)}
              isFavorited={isFavorited(listing.id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))
        )}
      </ScrollView>
      )}
      {resultsView === 'list' && visibleListings.length > 0 ? (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Map"
        onPress={() => setResultsView('map')}
        style={[styles.mapButton, { bottom: 26 + 64 + 12 + insets.bottom, backgroundColor: colors.dark }]}
      >
        <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
          <Path d="M9 4l-5 2v14l5-2 6 2 5-2V4l-5 2-6-2zM9 4v14M15 6v14" stroke={colors.onDark} strokeWidth={2} strokeLinejoin="round" />
        </Svg>
        <Text style={[styles.mapLabel, { color: colors.onDark }]}>Map</Text>
      </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f8f8',
  },
  searchPill: {
    flex: 1,
    minHeight: 44,
    borderRadius: radius.button,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: palette.teal,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: { fontFamily: fonts.heavy, fontSize: 11, color: palette.white },
  quickRow: { flexGrow: 0 },
  quickChips: { gap: 8, paddingHorizontal: 20, paddingTop: 12 },
  resultCount: { fontFamily: fonts.bold, fontSize: 14, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 8 },
  clearFilters: {
    alignSelf: 'stretch',
    marginTop: 4,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearFiltersLabel: { fontFamily: fonts.heavy, fontSize: 16, color: palette.white },
  mapButton: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 16,
    borderRadius: radius.button,
  },
  mapLabel: { fontFamily: fonts.heavy, fontSize: 15, color: palette.white },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  backButton: {
    padding: 4,
    marginRight: 8,
  },
  headerSearchRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    minWidth: 0,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20 * scale,
    paddingTop: 12,
  },
  searchBarPill: {
    flex: 1,
    maxWidth: 287 * scale,
    height: 42,
    backgroundColor: '#fff',
    borderRadius: 21,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 11,
    elevation: 4,
  },
  searchBarPillLeft: {
    flex: 1,
    justifyContent: 'center',
    marginRight: 8,
  },
  searchBarPillArrow: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchLocation: {
    fontFamily: fonts.heavy,
    fontSize: 15,
    textAlign: 'center',
  },
  dateText: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    textAlign: 'center',
  },
  dropDownArrow: {
    width: 16,
    height: 16,
  },
  filterButton: {
    width: 44,
    height: 44,
    backgroundColor: '#fff',
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.08,
    shadowRadius: 11,
    elevation: 4,
  },
  filterIcon: {
    width: 16,
    height: 17,
  },
  searchPanelBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  searchPanel: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: SEARCH_PANEL_HEIGHT,
    backgroundColor: '#fff',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    overflow: 'visible',
  },
  searchPanelBackBtn: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
    padding: 4,
  },
  searchPanelScroll: {
    flex: 1,
    marginTop: 48,
    paddingHorizontal: 20 * scale,
    paddingBottom: 120,
  },
  searchPanelSection: {
    paddingVertical: 14,
  },
  whereEditBlock: {
    zIndex: 2000,
    elevation: 2000,
    overflow: 'visible',
  },
  searchPanelLabel: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11,
    color: '#000',
    letterSpacing: 0.2,
    marginBottom: 8,
  },
  searchPanelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchPanelRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-end',
  },
  searchPanelValue: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: 'rgb(120,120,120)',
    flex: 1,
    marginRight: 8,
  },
  searchPanelEdit: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: COLORS.GREENY_BLUE_TWO,
  },
  // Inline WHERE editor (Edit -> City search -> Save)
  inlineCityInput: {
    borderWidth: 0,
    backgroundColor: 'transparent',
    borderRadius: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: 'rgb(120,120,120)',
    marginTop: 0,
  },
  inlineSuggestionsWrap: {
    marginTop: 8,
    paddingVertical: 6,
    borderWidth: 0,
    borderColor: 'transparent',
    borderRadius: 0,
  },
  inlineSuggestionItem: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 0,
  },
  inlineSuggestionText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: '#222',
  },
  inlineCityNextBtn: {
    marginTop: 0,
    alignSelf: 'flex-end',
  },
  inlineCityNextBtnText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: COLORS.GREENY_BLUE_TWO,
    letterSpacing: 0.2,
  },
  searchPanelCurrentLocation: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15,
    color: COLORS.GREENY_BLUE_TWO,
    letterSpacing: 0.2,
    textAlign: 'right',
  },
  searchPanelPin: {
    width: 20,
    height: 20,
    marginRight: 6,
  },
  searchPanelDivider: {
    height: 1,
    backgroundColor: '#eee',
  },
  refineBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  refineModal: {
    height: '75%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 20,
    paddingBottom: 20,
    overflow: 'hidden',
  },
  refineHandleWrap: {
    alignItems: 'center',
    marginTop: 19,
    marginBottom: 8,
  },
  refineHandle: {
    width: 48,
    height: 2,
    opacity: 0.5158110119047619,
    borderWidth: 3,
    borderColor: COLORS.MANGO_TWO,
    backgroundColor: 'transparent',
  },
  refineHeader: {
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 14,
  },
  refineHeaderLeft: {
    position: 'absolute',
    left: 0,
    width: 24,
    height: 24,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  refineHeaderRight: {
    position: 'absolute',
    right: 0,
    width: 24,
    height: 24,
  },
  refineClose: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 22,
    color: '#FFB131',
  },
  refineTitle: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 15,
    color: 'rgb(100, 100, 100)',
    letterSpacing: 0.2,
    textAlign: 'center',
    width: 59,
    height: 20,
  },
  refineScrollWrap: {
    flex: 1,
    minHeight: 0,
  },
  refineBody: {
    flex: 1,
    minHeight: 0,
  },
  refineBodyContent: {
    flexGrow: 1,
    paddingBottom: 16,
  },
  refineSection: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  refineDivider: {
    width: 332 * scale,
    height: 1,
    backgroundColor: 'rgba(151,151,151,0.2443)',
    alignSelf: 'center',
  },
  refineToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refineLabel: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11,
    color: 'rgba(0,0,0,0.699)',
    letterSpacing: 0.2,
    marginBottom: 10,
    minHeight: 15,
  },
  refineSelectRow: {
    height: 40,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#EAEAEA',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refineSelectText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 13,
    color: '#9B9B9B',
  },
  refineSelectArrow: {
    width: 14,
    height: 14,
  },
  refineSectionSort: {
    position: 'relative',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  refineSortMenu: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '100%',
    zIndex: 1000,
    paddingTop: 6,
  },
  refineSortMenuInner: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    backgroundColor: '#fff',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  refineSortItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  refineSortItemText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 13,
    color: '#4A4A4A',
  },
  refineToggleStub: {
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F2F2F2',
    alignSelf: 'flex-end',
    width: 52,
  },
  refinePriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refinePriceMeta: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11,
    color: '#C1C1C1',
  },
  refinePriceSlider: {
    width: 332 * scale,
    height: 30,
    alignSelf: 'center',
    justifyContent: 'center',
  },
  refinePriceSliderTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#F0F0F0',
  },
  refinePriceSliderSelected: {
    position: 'absolute',
    height: 3,
    borderRadius: 1.5,
    backgroundColor: COLORS.GREENY_BLUE_TWO,
  },
  refinePriceSliderThumb: {
    position: 'absolute',
    width: PRICE_THUMB_SIZE,
    height: PRICE_THUMB_SIZE,
    borderRadius: PRICE_THUMB_SIZE / 2,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: COLORS.GREENY_BLUE_TWO,
  },
  refineTypeCardSelected: {
    borderColor: COLORS.GREENY_BLUE_TWO,
    backgroundColor: 'rgba(76,182,177,0.06)',
  },
  refineVehicleTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
    marginTop: 8,
  },
  refineVehicleTypeCard: {
    width: '31%',
    minHeight: 90,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  refineVehicleTypeIcon: {
    width: 69,
    height: 45,
    marginBottom: 6,
    tintColor: COLORS.GREENY_BLUE_TWO,
  },
  refineVehicleTypeText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 9,
    color: 'rgba(0,0,0,0.694)',
    textAlign: 'center',
    letterSpacing: 0.1,
    textTransform: 'uppercase',
  },
  refineTwoColRow: {
    flexDirection: 'row',
    gap: 12,
  },
  refineCol: {
    flex: 1,
  },
  refineColorPickerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    minHeight: 50,
  },
  refineColorScrollView: {
    flex: 1,
  },
  refineColorPickerArrow: {
    width: 7 * scale,
    height: 12 * scale,
    marginLeft: 12 * scale,
  },
  refineColorSwatchContainer: {
    alignItems: 'center',
    marginRight: 28 * scale,
  },
  refineColorSwatch: {
    width: 32 * scale,
    height: 32 * scale,
    borderRadius: 16 * scale,
    position: 'relative',
  },
  refineWhiteColorSwatch: {
    borderWidth: 1 * scale,
    borderColor: '#E0E0E0',
  },
  refineSelectedColorSwatch: {
    borderWidth: 2 * scale,
    borderColor: '#FFB131',
  },
  refineSelectedColorBorder: {
    position: 'absolute',
    top: -2 * scale,
    left: -2 * scale,
    right: -2 * scale,
    bottom: -2 * scale,
    borderRadius: 18 * scale,
    borderWidth: 2 * scale,
    borderColor: '#FFB131',
  },
  refineSelectedColorText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 10 * scale,
    color: '#8E8E8E',
    letterSpacing: 0.2,
    marginTop: 4 * scale,
    textAlign: 'center',
  },
  refineCarFeatureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  refineCarFeatureCard: {
    width: REFINE_CAR_FEATURE_CARD_SIZE,
    height: REFINE_CAR_FEATURE_CARD_SIZE,
    backgroundColor: '#FFFFFF',
    borderRadius: 8 * scale,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12 * scale,
    position: 'relative',
  },
  refineCarFeatureCardSelected: {
    borderColor: COLORS.GREENY_BLUE_TWO,
  },
  refineCarFeatureIcon: {
    width: 70,
    height: 70,
    marginBottom: 8 * scale,
  },
  refineCarFeatureIconSelected: {
    tintColor: COLORS.GREENY_BLUE_TWO,
  },
  refineCarFeatureLabel: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 9 * scale,
    color: '#4A4A4A',
    textAlign: 'center',
    letterSpacing: 0.2,
    paddingHorizontal: 4,
  },
  refineCarFeatureLabelSelected: {
    color: COLORS.GREENY_BLUE_TWO,
  },
  refineCarFeatureBorderOverlay: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 8 * scale,
    borderWidth: 2,
    borderColor: COLORS.GREENY_BLUE_TWO,
    backgroundColor: 'transparent',
  },
  refineMoreFeaturesWrap: {
    marginTop: 10,
    alignItems: 'center',
    paddingVertical: 6,
  },
  refineMoreFeatures: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 16,
    color: COLORS.YELLOWISH_ORANGE,
    letterSpacing: 0.2,
    textAlign: 'center',
    width: 104,
    height: 22,
  },
  refineApplyBtn: {
    backgroundColor: COLORS.GREENY_BLUE_TWO,
    borderRadius: 25,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  refineApplyText: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 16,
    color: '#fff',
    letterSpacing: 0.2,
  },
  distanceScrollContent: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
    paddingRight: 20,
  },
  distanceChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E0E0E0',
  },
  distanceChipSelected: {
    borderColor: COLORS.GREENY_BLUE_TWO,
    backgroundColor: 'rgba(76, 182, 177, 0.08)',
  },
  distanceChipText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 13,
    color: '#9B9B9B',
  },
  distanceChipTextSelected: {
    color: COLORS.GREENY_BLUE_TWO,
  },
  searchPanelSearchBtn: {
    width: 331 * scale,
    height: 50,
    backgroundColor: COLORS.GREENY_BLUE_TWO,
    borderRadius: 25,
    marginBottom: 20,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchPanelSearchBtnText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 16,
    color: 'rgb(247, 247, 247)',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  emptyState: {
    alignItems: 'center',
    paddingTop: 48 * scale,
    gap: 12,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 20,
    color: '#0E262B',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15,
    color: '#9B9B9B',
    textAlign: 'center',
  },
  list: {
    gap: 16 * scale,
  },
});
