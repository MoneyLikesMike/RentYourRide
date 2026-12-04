import { useCallback } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Button from '../components/ui/Button';
import RideCard from '../components/ui/RideCard';
import ScreenHeader from '../components/ui/ScreenHeader';
import { HostingScroll } from '../components/ui/HostingScroll';
import { fonts, palette, spacing, type, useThemeColors } from '../constants/theme';
import { useFavorites } from '../context/FavoritesContext';
import { navigateToVehicleDetail } from '../utils/navigateRootStack';

export default function FavouritesScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { favorites, isFavorited, toggleFavorite } = useFavorites();

  const openListing = useCallback(
    (listing) => {
      navigateToVehicleDetail(navigation, listing);
    },
    [navigation],
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <Text style={[styles.title, { color: colors.text }]}>Favourites</Text>
        {favorites.length === 0 ? (
          <View style={styles.empty}>
            <View style={[styles.art, { backgroundColor: colors.tinted }]}>
              <Ionicons name="heart" size={28} color={palette.teal} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>Nothing saved yet</Text>
            <Text style={[type.body, styles.emptyBody, { color: colors.textSecondary }]}>
              Tap the heart on any ride to keep it here.
            </Text>
            <Button
              label="Browse rides"
              onPress={() => navigation.getParent()?.navigate('HomeTab')}
            />
          </View>
        ) : (
          favorites.map((listing) => (
            <RideCard
              key={listing.id}
              listing={listing}
              onPress={() => openListing(listing)}
              isFavorited={isFavorited(listing.id)}
              onToggleFavorite={toggleFavorite}
            />
          ))
        )}
      </HostingScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, gap: 16 },
  title: { fontFamily: fonts.display, fontSize: 32, lineHeight: 36 },
  empty: { gap: 12, paddingTop: 48 },
  art: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, textAlign: 'center' },
  emptyBody: { textAlign: 'center' },
});
