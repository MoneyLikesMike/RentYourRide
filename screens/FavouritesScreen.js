import { useCallback } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import ResultScreen from '../components/ui/ResultScreen';
import StateArt from '../components/states/StateArt';
import {
  OfflineScreen,
  WentWrongScreen,
  loadFailureKind,
} from '../components/states/ProblemScreens';
import RideCard from '../components/ui/RideCard';
import ScreenHeader from '../components/ui/ScreenHeader';
import { HostingScroll } from '../components/ui/HostingScroll';
import { palette, spacing, useThemeColors } from '../constants/theme';
import { useFavorites } from '../context/FavoritesContext';
import { useNetwork } from '../context/NetworkContext';
import { navigateToVehicleDetail } from '../utils/navigateRootStack';

export default function FavouritesScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { online } = useNetwork();
  const {
    favorites,
    favoritesReady,
    favoritesError,
    isFavorited,
    toggleFavorite,
    refreshFavoritesFromApi,
  } = useFavorites();

  const openListing = useCallback(
    (listing) => {
      navigateToVehicleDetail(navigation, listing);
    },
    [navigation],
  );

  if (!favoritesReady) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.background }]}>
        <ScreenHeader title="" onBack={() => navigation.goBack()} />
        <ActivityIndicator color={palette.teal} style={styles.spinner} />
      </View>
    );
  }

  const failureKind = favorites.length === 0
    ? loadFailureKind(favoritesError, online)
    : null;
  if (failureKind === 'offline') {
    return (
      <OfflineScreen
        onBack={() => navigation.goBack()}
        onRetry={() => refreshFavoritesFromApi?.()}
      />
    );
  }
  if (failureKind === 'wrong') {
    return (
      <WentWrongScreen
        onBack={() => navigation.goBack()}
        onRetry={() => refreshFavoritesFromApi?.()}
      />
    );
  }

  if (favorites.length === 0) {
    return (
      <ResultScreen
        onBack={() => navigation.goBack()}
        title="Nothing saved yet"
        subtitle="Tap the heart on any ride to keep it here."
        illustration={<StateArt name="car-outline" badge="heart" />}
      >
        <Button label="Browse rides" onPress={() => navigation.getParent()?.navigate('HomeTab')} />
      </ResultScreen>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Favourites" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        {favorites.map((listing) => (
          <RideCard
            key={listing.id}
            listing={listing}
            onPress={() => openListing(listing)}
            isFavorited={isFavorited(listing.id)}
            onToggleFavorite={toggleFavorite}
          />
        ))}
      </HostingScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  spinner: { marginTop: 48 },
  scroll: { paddingHorizontal: spacing.screen, gap: 16, paddingTop: 8 },
});
