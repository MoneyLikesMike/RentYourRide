import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { searchListings } from '../services/listingsApi';
import { isMarketplaceListing } from './searchLocation';
import { loadRecentSearches } from './recentSearches';

const CACHE_KEY = '@ryr/home-discovery-pool';
const FRESH_FIX_MS = 2000;
const NEARBY_RADIUS_KM = 80;
const MIN_NEARBY = 3;

const timings = {};
let startedAt = 0;
let started = false;
let state = {
  pool: [],
  origin: null,
  loading: true,
};
const listeners = new Set();

const TIMING_KEY = '@ryr/home-discovery-timings';

function persistTimings() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return;
  AsyncStorage.setItem(TIMING_KEY, JSON.stringify(getHomeDiscoveryTimings())).catch(() => {});
}

export function noteFirstRideDrawn(ms) {
  timings.firstRide = ms;
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log(`[home-discovery] first ride drawn ${ms}ms`);
  }
  persistTimings();
}

function logStep(step, ms, extra) {
  timings[step] = ms;
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log(`[home-discovery] ${step} ${ms}ms${extra ? ` ${extra}` : ''}`);
  }
}

function emit() {
  listeners.forEach((listener) => listener(state));
}

export function getHomeDiscoverySnapshot() {
  return state;
}

export function getHomeDiscoveryTimings() {
  return { ...timings, startedAt };
}

export function subscribeHomeDiscovery(listener) {
  listener(state);
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function withTimeout(promise, ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

function coordsOf(position) {
  const latitude = Number(position?.coords?.latitude);
  const longitude = Number(position?.coords?.longitude);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

async function readCache() {
  try {
    const raw = await AsyncStorage.getItem(CACHE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    const pool = Array.isArray(parsed?.pool) ? parsed.pool.filter(isMarketplaceListing) : [];
    const origin =
      parsed?.origin &&
      Number.isFinite(Number(parsed.origin.latitude)) &&
      Number.isFinite(Number(parsed.origin.longitude))
        ? { latitude: Number(parsed.origin.latitude), longitude: Number(parsed.origin.longitude) }
        : null;
    return { pool, origin };
  } catch (_) {
    return { pool: [], origin: null };
  }
}

async function writeCache(pool, origin) {
  try {
    const slim = pool.slice(0, 24).map((listing) => {
      const photos = Array.isArray(listing?.photos) ? listing.photos.slice(0, 1) : [];
      return { ...listing, photos };
    });
    await AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ pool: slim, origin: origin || null }));
  } catch (_) {
    /* the next launch still searches */
  }
}

async function timedSearch(label, params) {
  const began = Date.now();
  try {
    const rows = await searchListings(params);
    const list = Array.isArray(rows) ? rows : [];
    logStep(label, Date.now() - began, `${list.length} rides`);
    return list;
  } catch (error) {
    logStep(label, Date.now() - began, error?.message || 'failed');
    return [];
  }
}

/**
 * Last known position first. A fresh fix is limited to 2s and never blocks
 * when a last known position already exists. Never prompts for permission.
 */
async function resolveLaunchPlace() {
  const began = Date.now();
  let permission = 'undetermined';
  try {
    const current = await Location.getForegroundPermissionsAsync();
    permission = current?.status || 'undetermined';
  } catch (_) {
    permission = 'undetermined';
  }

  if (permission !== 'granted') {
    const recent = await loadRecentSearches();
    const city = recent[0]?.city || '';
    logStep('location', Date.now() - began, permission === 'denied' ? `denied city=${city || 'everywhere'}` : `no-prompt city=${city || 'everywhere'}`);
    return { origin: null, city };
  }

  let lastKnown = null;
  try {
    lastKnown = coordsOf(await Location.getLastKnownPositionAsync());
  } catch (_) {
    lastKnown = null;
  }
  logStep('location', Date.now() - began, lastKnown ? 'last-known' : 'no-last-known');

  const freshBegan = Date.now();
  const freshPromise = withTimeout(
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
    FRESH_FIX_MS,
  ).then((position) => {
    const coords = coordsOf(position);
    logStep('location-fresh', Date.now() - freshBegan, coords ? 'fix' : 'timeout');
    return coords;
  });

  if (lastKnown) {
    freshPromise.then(() => {});
    return { origin: lastKnown, city: '' };
  }

  const fresh = await freshPromise;
  if (fresh) return { origin: fresh, city: '' };

  const recent = await loadRecentSearches();
  return { origin: null, city: recent[0]?.city || '' };
}

function choosePool(localRows, everywhereRows) {
  if (localRows.length >= MIN_NEARBY) return localRows;
  if (everywhereRows.length) return everywhereRows;
  return localRows;
}

async function run() {
  const cached = await readCache();
  if (cached.pool.length) {
    state = { pool: cached.pool, origin: cached.origin, loading: true };
    emit();
    logStep('cache', Date.now() - startedAt, `${cached.pool.length} rides`);
  }

  const place = await resolveLaunchPlace();
  const recents = await loadRecentSearches();
  const savedDates = recents[0]?.dates;
  const dateQuery = savedDates?.start != null && savedDates?.end != null
    ? { start: savedDates.start, end: savedDates.end }
    : {};
  const localParams = place.origin
    ? { latitude: place.origin.latitude, longitude: place.origin.longitude, radiusKm: NEARBY_RADIUS_KM, ...dateQuery }
    : place.city
      ? { city: place.city, ...dateQuery }
      : null;

  const [localRows, everywhereRows] = await Promise.all([
    localParams ? timedSearch(place.origin ? 'search-80km' : 'search-city', localParams) : Promise.resolve([]),
    timedSearch('search-everywhere', dateQuery),
  ]);

  const picked = choosePool(localRows, everywhereRows).filter(isMarketplaceListing);
  const nextPool = picked.length ? picked : state.pool;
  state = {
    pool: nextPool,
    origin: place.origin || state.origin,
    loading: false,
  };
  emit();
  if (picked.length) writeCache(picked, state.origin);
  persistTimings();
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    console.log('[home-discovery] done', JSON.stringify(getHomeDiscoveryTimings()));
  }
}

/** Starts once, when the app mounts, including while the launch video is playing. */
export function startHomeDiscovery() {
  if (started) return;
  started = true;
  startedAt = Date.now();
  run().catch((error) => {
    logStep('failed', Date.now() - startedAt, error?.message || 'failed');
    state = { ...state, loading: false };
    emit();
  });
}
