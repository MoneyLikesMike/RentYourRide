import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Button from '../../components/ui/Button';
import { HostingScroll } from '../../components/ui/HostingScroll';
import ScreenHeader from '../../components/ui/ScreenHeader';
import TextField from '../../components/ui/TextField';
import { fonts, palette, useThemeColors } from '../../constants/theme';
import { useGuestBookings } from '../../context/GuestBookingsContext';
import { rideLabel } from '../../utils/rideLabel';

const TAGS = [
  { key: 'on_time', label: 'On time' },
  { key: 'respectful', label: 'Respectful' },
  { key: 'squeaky_clean', label: 'Squeaky clean' },
  { key: 'would_host_again', label: 'Would host again' },
];
const WORDS = ['', 'Not great', 'Could be better', 'Okay', 'Good', 'Amazing'];

export default function HostReviewGuestScreen({ navigation, route }) {
  const colors = useThemeColors();
  const { bookingId } = route.params || {};
  const { getBookingById, updateGuestBooking } = useGuestBookings();
  const booking = getBookingById(bookingId);
  const [rating, setRating] = useState(5);
  const [tags, setTags] = useState([]);
  const [publicReview, setPublicReview] = useState('');
  const [privateNote, setPrivateNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const guest = String(booking?.guestName || 'Guest').trim().split(' ')[0] || 'Guest';

  const toggle = (key) => {
    setTags((current) => (current.includes(key) ? current.filter((item) => item !== key) : [...current, key]));
  };

  const submit = async () => {
    if (!booking?.id) return;
    setBusy(true);
    setError('');
    try {
      await updateGuestBooking(booking.id, {
        hostReviewOfGuestRating: rating,
        hostReviewOfGuestBadgeKeys: tags,
        hostReviewOfGuestPublic: publicReview.trim(),
        hostReviewOfGuestPrivateNote: privateNote.trim(),
        hostReviewOfGuestSubmittedAt: Date.now(),
        reviewRole: 'host',
        rating,
        reviewText: publicReview.trim(),
      });
      navigation.replace('ReviewSentScreen');
    } catch (err) {
      setError(err?.message || 'Could not send the review.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="Review" onBack={() => navigation.goBack()} />
      <HostingScroll contentContainerStyle={styles.scroll}>
        <Text style={[styles.kicker, { color: colors.textSecondary }]}>{`${rideLabel(booking?.listingSnapshot)} · ${guest}`}</Text>
        <Text style={[styles.title, { color: colors.text }]}>{`How was ${guest} as a guest?`}</Text>
        <View style={styles.stars}>
          {[1, 2, 3, 4, 5].map((value) => (
            <Pressable key={value} accessibilityRole="button" accessibilityLabel={`${value} stars`} onPress={() => setRating(value)}>
              <Text style={[styles.star, { color: value <= rating ? palette.yellow : colors.separator }]}>★</Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.word, { color: colors.textSecondary }]}>{WORDS[rating]}</Text>
        <Text style={[styles.section, { color: colors.text }]}>What stood out?</Text>
        <View style={styles.tags}>
          {TAGS.map((tag) => {
            const on = tags.includes(tag.key);
            return (
              <Pressable key={tag.key} accessibilityRole="button" onPress={() => toggle(tag.key)} style={[styles.tag, { backgroundColor: on ? colors.tinted : colors.fill, borderColor: on ? palette.teal : 'transparent' }]}>
                <Text style={[styles.tagText, { color: colors.text }]}>{tag.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <TextField label="Public review" value={publicReview} onChangeText={setPublicReview} hint="Other hosts see this" />
        <TextField label="Private note" value={privateNote} onChangeText={setPrivateNote} hint={`Only ${guest} sees this`} />
        <Text style={[styles.kicker, { color: colors.textSecondary }]}>Reviews are shared when you both have reviewed, or after 14 days.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button label="Submit review" onPress={submit} loading={busy} />
      </HostingScroll>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 32, gap: 12 },
  kicker: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20 },
  title: { fontFamily: fonts.display, fontSize: 28, lineHeight: 32 },
  stars: { flexDirection: 'row', gap: 8 },
  star: { fontSize: 46, lineHeight: 52 },
  word: { fontFamily: fonts.heavy, fontSize: 16 },
  section: { fontFamily: fonts.heavy, fontSize: 16 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { borderRadius: 999, borderWidth: 1.5, paddingHorizontal: 12, paddingVertical: 8 },
  tagText: { fontFamily: fonts.heavy, fontSize: 14 },
  error: { fontFamily: fonts.heavy, color: palette.error },
});
