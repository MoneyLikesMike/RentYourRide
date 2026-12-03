import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Button from '../components/ui/Button';
import ScreenHeader from '../components/ui/ScreenHeader';
import useTripBooking from '../components/trips/useTripBooking';
import { fonts, palette, useThemeColors } from '../constants/theme';
import { useGuestBookings } from '../context/GuestBookingsContext';
import { useListings } from '../context/ListingsContext';
import { useUserProfile } from '../context/UserProfileContext';
import * as bookingsApi from '../services/bookingsApi';
import { averageRatingFromReviews } from '../utils/guestListingReview';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { formatTripRangeShort } from '../utils/tripLocalDate';
import { displayTitle, personName } from '../utils/tripsList';
import { rideLabel } from '../utils/rideLabel';

const WORDS = ['', 'Not great', 'Okay', 'Good', 'Great', 'Amazing!'];
const COMPLIMENTS = [
  { key: 'service', label: 'Excellent Service' },
  { key: 'vehicle', label: 'Cool vehicle' },
  { key: 'value', label: 'Great value' },
  { key: 'communication', label: 'Great communication' },
];

export default function GuestHostReviewScreen({ navigation, route }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { bookingId } = route.params || {};
  const booking = useTripBooking(bookingId);
  const { getBookingById } = useGuestBookings();
  const stored = booking || (bookingId ? getBookingById(bookingId) : null);
  const { listings, updateListing } = useListings();
  const { firstName, lastName, photoUri, joinedYear } = useUserProfile();
  const [rating, setRating] = useState(5);
  const [picked, setPicked] = useState(() => new Set());
  const [note, setNote] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);

  const host = personName(stored, 'host');
  const photo = useMemo(() => {
    const raw = stored?.listingSnapshot?.hostPhotoUri || stored?.hostPhotoUri || stored?.host?.avatarUrl;
    const uri = resolveMediaUrl(raw);
    return uri ? { uri } : null;
  }, [stored?.listingSnapshot?.hostPhotoUri, stored?.hostPhotoUri, stored?.host?.avatarUrl]);
  const initial = (host || 'H').trim().slice(0, 1).toUpperCase();

  const toggle = useCallback((key) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  const submit = useCallback(async () => {
    if (!stored?.id || busy) return;
    setBusy(true);
    const compliments = COMPLIMENTS.filter((item) => picked.has(item.key)).map((item) => item.label);
    const guestDisplay = (
      (stored.guestName || '').trim()
      || [firstName, lastName].map((part) => (part || '').trim()).filter(Boolean).join(' ')
      || 'Guest'
    );
    const listingId = stored.listingSnapshot?.id != null ? String(stored.listingSnapshot.id) : stored.listingId;
    try {
      if (listingId) {
        const listing = listings.find((item) => String(item.id) === String(listingId));
        if (listing) {
          const entry = {
            bookingId: String(stored.id),
            rating,
            publicText: note.trim(),
            badgeKeys: Array.from(picked),
            guestName: guestDisplay,
            guestPhotoUri: photoUri || stored.guestPhotoUri || null,
            guestJoinedYear: joinedYear ?? null,
            submittedAt: Date.now(),
            vehicleTitle: rideLabel(stored.listingSnapshot),
          };
          const prev = Array.isArray(listing.guestReviews) ? listing.guestReviews : [];
          const next = [...prev.filter((item) => item.bookingId !== entry.bookingId), entry];
          const avg = averageRatingFromReviews(next);
          updateListing(listing.id, { guestReviews: next, hostRating: avg != null ? avg : rating });
        }
      }
      await bookingsApi.submitReview(stored.id, {
        role: 'guest',
        rating,
        text: note.trim(),
        compliments,
        privateNote: privateNote.trim(),
      });
      navigation.replace('ReviewSentScreen', { bookingId: stored.id });
    } catch (error) {
      Alert.alert('Could not submit review', error?.message || 'Try again.');
      setBusy(false);
    }
  }, [stored, busy, picked, firstName, lastName, listings, rating, note, photoUri, joinedYear, privateNote, updateListing, navigation]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader icon="close" onBack={() => navigation.goBack()} accessibilityLabel="Close" />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 110, gap: 18 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.host}>
          {photo && !photoFailed ? (
            <Image source={photo} style={styles.avatar} onError={() => setPhotoFailed(true)} />
          ) : (
            <View style={[styles.avatar, styles.initial, { backgroundColor: palette.mint }]}>
              <Text style={[styles.initialText, { color: palette.deepTeal }]}>{initial}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.hostName, { color: colors.text }]}>{host}</Text>
            <Text style={[styles.ride, { color: colors.textSecondary }]}>
              {stored ? `${displayTitle(stored)} · ${formatTripRangeShort(stored.bookingDates, stored.listingSnapshot) || ''}` : 'Your ride'}
            </Text>
          </View>
        </View>
        <Text style={[styles.title, { color: colors.text }]}>How was your trip?</Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`} onPress={() => setRating(n)} hitSlop={6}>
              <Ionicons name={n <= rating ? 'star' : 'star-outline'} size={46} color={n <= rating ? palette.yellow : colors.separator} />
            </Pressable>
          ))}
        </View>
        <Text style={[styles.word, { color: palette.deepTeal }]}>{WORDS[rating]}</Text>
        <View style={styles.chips}>
          {COMPLIMENTS.map((item) => {
            const on = picked.has(item.key);
            return (
              <Pressable
                key={item.key}
                onPress={() => toggle(item.key)}
                style={[styles.chip, { backgroundColor: on ? colors.dark : colors.fill }]}
              >
                <Text style={[styles.chipLabel, { color: on ? colors.onDark : colors.text }]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Field
          label="Anything to add? (optional)"
          value={note}
          onChangeText={setNote}
          placeholder="Tell other guests about it"
        />
        <Field
          label="Private note (only your host sees this)"
          value={privateNote}
          onChangeText={setPrivateNote}
          placeholder="Only the host can see this"
        />
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16), backgroundColor: colors.background }]}>
        <Button label="Submit review" onPress={submit} loading={busy} disabled={!stored} />
      </View>
    </View>
  );
}

function Field({ label, value, onChangeText, placeholder }) {
  const colors = useThemeColors();
  return (
    <View style={[styles.field, { backgroundColor: colors.fill }]}>
      <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textTertiary}
        style={[styles.input, { color: colors.text }]}
        multiline
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  host: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28 },
  initial: { alignItems: 'center', justifyContent: 'center' },
  initialText: { fontFamily: fonts.heavy, fontSize: 20 },
  hostName: { fontFamily: fonts.heavy, fontSize: 17 },
  ride: { fontFamily: fonts.semibold, fontSize: 14, marginTop: 2 },
  title: { fontFamily: fonts.display, fontSize: 30, lineHeight: 34 },
  stars: { flexDirection: 'row', gap: 8, marginTop: -8 },
  word: { fontFamily: fonts.heavy, fontSize: 15, marginTop: -10 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 16, paddingVertical: 10 },
  chipLabel: { fontFamily: fonts.heavy, fontSize: 14 },
  field: { borderRadius: 18, paddingHorizontal: 16, paddingVertical: 8, minHeight: 62 },
  fieldLabel: { fontFamily: fonts.bold, fontSize: 12 },
  input: { fontFamily: fonts.semibold, fontSize: 17, padding: 0, minHeight: 28 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12 },
});
