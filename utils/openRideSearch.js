import { searchListings } from '../services/listingsApi';
import { createDefaultBookingDates } from './bookingDatesDefaults';
import { isMarketplaceListing, resolveSearchCity, formatLocationLabel } from './searchLocation';

/**
 * Open Results, or the existing empty-city screen when the search has no rides.
 * `bookingDates` comes from the Dates sheet. `replace` swaps the current screen for Results.
 */
function openScreen(navigation, name, params, replace) {
  if (replace && typeof navigation.getState === 'function' && typeof navigation.reset === 'function') {
    const routes = navigation.getState()?.routes || [];
    const home = routes.find((route) => route.name === 'HomeScreen');
    const leavesSheet = routes.some((route) => route.name === 'WhereToScreen' || route.name === 'CalendarScreen');
    if (home && leavesSheet) {
      navigation.reset({
        index: 1,
        routes: [
          { key: home.key, name: home.name, params: home.params },
          { name, params },
        ],
      });
      return;
    }
  }
  if (replace && typeof navigation.replace === 'function') {
    navigation.replace(name, params);
    return;
  }
  navigation.navigate(name, params);
}

export function navigateToRideResults(navigation, params = {}) {
  const listings = (Array.isArray(params.listings) ? params.listings : []).filter(isMarketplaceListing);
  const bookingDates = params.bookingDates || createDefaultBookingDates();
  if (!listings.length) {
    openScreen(navigation, 'EmptyVehicleSearchScreen', {
      location: params.emptyLocation || formatLocationLabel(params.locationQuery || params.city || ''),
      province: params.province || '',
    }, params.replace);
    return;
  }
  const latitude = Number(params.latitude);
  const longitude = Number(params.longitude);
  openScreen(navigation, 'SearchResultsScreen', {
    city: params.city || '',
    listings,
    country: params.country || undefined,
    region: params.region || params.province || undefined,
    locationQuery: params.locationQuery,
    ...(params.headerLabel ? { headerLabel: params.headerLabel } : {}),
    bookingDates,
    ...(Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : {}),
  }, params.replace);
}

/** The place search Home used before Where to? existed. */
export async function searchAndOpenResults(navigation, deps, args) {
  const { getListingsByCity, mergeRemoteListings } = deps;
  const { city, query } = resolveSearchCity({
    city: args.explicitCity,
    query: typeof args.searchInput === 'string' ? args.searchInput : '',
    country: args.country,
    region: args.region,
  });
  const displayLocation = formatLocationLabel(city || query);
  if (!city) {
    navigation.navigate('EmptyVehicleSearchScreen', { location: displayLocation });
    return { city: '', query, listings: [] };
  }

  const latitude = Number(args.latitude);
  const longitude = Number(args.longitude);
  const origin =
    Number.isFinite(latitude) && Number.isFinite(longitude) ? { latitude, longitude } : null;

  const dates = args.bookingDates;
  const dateQuery = dates?.start != null && dates?.end != null
    ? { start: dates.start, end: dates.end }
    : {};
  let remoteResults = null;
  try {
    remoteResults = await searchListings(origin
      ? { city, latitude, longitude, ...dateQuery }
      : { city, ...dateQuery });
    if (Array.isArray(remoteResults)) mergeRemoteListings(remoteResults);
  } catch (_) {
    remoteResults = null;
  }

  const listings = Array.isArray(remoteResults)
    ? remoteResults.filter(isMarketplaceListing)
    : getListingsByCity(city).filter(isMarketplaceListing);

  navigateToRideResults(navigation, {
    city,
    listings,
    country: args.country,
    region: args.region,
    locationQuery: typeof args.searchInput === 'string' ? args.searchInput : query,
    latitude: origin?.latitude,
    longitude: origin?.longitude,
    bookingDates: args.bookingDates,
    emptyLocation: formatLocationLabel(query || city),
    province: args.region || '',
    replace: args.replace,
  });

  return { city, query, listings };
}
