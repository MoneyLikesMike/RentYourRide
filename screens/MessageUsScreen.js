import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import ChoiceChips from '../components/ui/ChoiceChips';
import { fonts, palette, radius, spacing, type, useThemeColors } from '../constants/theme';
import { MESSAGE_US_TOPICS } from '../constants/helpTopics';
import { COMPANY_PHONE_DISPLAY } from '../constants/companyContact';
import { createSupportCase, uploadSupportPhoto } from '../services/supportApi';
import { listBookings } from '../services/bookingsApi';
import { useAuth } from '../context/AuthContext';
import { tripCardTitle } from '../utils/activeGuestTrip';

const TOPIC_LABELS = Object.fromEntries(MESSAGE_US_TOPICS.map((t) => [t.key, t.label]));

export default function MessageUsScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const { user } = useAuth();
  const [topic, setTopic] = useState(route.params?.prefilledTopic === 'A trip' ? 'trip' : 'trip');
  const [message, setMessage] = useState(route.params?.prefilledMessage || '');
  const [booking, setBooking] = useState(route.params?.booking || null);
  const [photos, setPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [trips, setTrips] = useState(null);

  const loadTrips = useCallback(async () => {
    try {
      const rows = await listBookings('guest');
      setTrips(Array.isArray(rows) ? rows.slice(0, 20) : []);
    } catch {
      setTrips([]);
    }
  }, []);

  React.useEffect(() => {
    if (route.params?.booking) return;
    if (route.params?.bookingId && !booking) {
      const id = route.params.bookingId;
      listBookings('guest')
        .then((rows) => {
          const match = (rows || []).find((b) => b.id === id);
          if (match) setBooking(match);
        })
        .catch(() => {});
    }
  }, [booking, route.params?.booking, route.params?.bookingId]);

  const showTripPicker = topic === 'trip';
  const email = user?.email || 'your email';

  const canSend = message.trim().length >= 10 && !busy;

  const onAddPhoto = async () => {
    if (photos.length >= 3) {
      Alert.alert('Limit reached', 'You can attach up to 3 photos.');
      return;
    }
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Photos', 'Allow photo access to attach an image.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    setPhotos((prev) => [...prev, { uri: asset.uri, local: true }]);
  };

  const onSend = async () => {
    if (!canSend) return;
    setBusy(true);
    try {
      const urls = [];
      for (const photo of photos) {
        if (photo.url) {
          urls.push(photo.url);
          continue;
        }
        const uploaded = await uploadSupportPhoto({
          uri: photo.uri,
          fileName: 'support.jpg',
          mimeType: 'image/jpeg',
        });
        if (uploaded?.url) urls.push(uploaded.url);
      }
      const attachedId = booking?.id || route.params?.bookingId;
      const res = await createSupportCase({
        topic: TOPIC_LABELS[topic] || topic,
        message: message.trim(),
        bookingId: showTripPicker && attachedId ? attachedId : (route.params?.noShowDispute ? attachedId : undefined),
        photoUrls: urls,
        kind: route.params?.noShowDispute ? 'no_show_dispute' : undefined,
      });
      navigation.replace('MessageSentScreen', {
        caseNumber: res.caseNumber,
        email,
        booking,
      });
    } catch (err) {
      Alert.alert('Could not send', err?.message || 'Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };

  const tripOptions = useMemo(() => trips || [], [trips]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader icon="close" title="Message us" onBack={() => navigation.goBack()} />
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 100 }]}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[type.buttonSmall, { color: colors.text }]}>What&apos;s it about?</Text>
        <ChoiceChips options={MESSAGE_US_TOPICS} value={topic} onChange={setTopic} />

        {showTripPicker ? (
          <>
            <Text style={[type.buttonSmall, { color: colors.text, marginTop: 8 }]}>Which trip?</Text>
            {booking ? (
              <View style={[styles.tripCard, { borderColor: palette.teal, backgroundColor: colors.surface }]}>
                {booking.listingSnapshot?.coverPhotoUrl ? (
                  <Image
                    source={{ uri: booking.listingSnapshot.coverPhotoUrl }}
                    style={styles.tripThumb}
                  />
                ) : null}
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[type.buttonSmall, { color: colors.text }]}>{tripCardTitle(booking)}</Text>
                  <Text style={[type.helper, { color: colors.textSecondary }]}>Selected trip</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    loadTrips();
                    Alert.alert(
                      'Change trip',
                      'Pick a trip from your list in the next update, or go back and open Help from that trip.',
                    );
                  }}
                >
                  <Text style={[type.link, { color: palette.teal }]}>Change</Text>
                </Pressable>
              </View>
            ) : (
              <Pressable onPress={loadTrips} style={[styles.tripCard, { borderColor: colors.separator }]}>
                <Text style={[type.body, { color: colors.textSecondary }]}>Choose a trip (optional)</Text>
              </Pressable>
            )}
            {tripOptions.length ? (
              <View style={styles.tripList}>
                {tripOptions.slice(0, 5).map((t) => (
                  <Pressable key={t.id} onPress={() => setBooking(t)} style={styles.tripPick}>
                    <Text style={[type.helper, { color: colors.text }]} numberOfLines={1}>
                      {tripCardTitle(t)}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </>
        ) : null}

        <View style={[styles.messageBox, { backgroundColor: colors.fill }]}>
          <Text style={[type.fieldLabel, { color: colors.textSecondary }]}>Tell us what happened</Text>
          <TextInput
            multiline
            value={message}
            onChangeText={setMessage}
            maxLength={1000}
            style={[styles.messageInput, { color: colors.text }]}
            textAlignVertical="top"
          />
          <Text style={[type.helper, styles.counter, { color: colors.textTertiary }]}>
            {message.length} / 1000
          </Text>
        </View>

        <View style={styles.photoRow}>
          {photos.map((photo) => (
            <Image key={photo.uri} source={{ uri: photo.uri }} style={styles.photoThumb} />
          ))}
          {photos.length < 3 ? (
            <Pressable
              accessibilityRole="button"
              onPress={onAddPhoto}
              style={[styles.addPhoto, { borderColor: palette.teal }]}
            >
              <Ionicons name="camera-outline" size={24} color={palette.teal} />
              <Text style={[type.helper, { color: palette.teal }]}>Add photo</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={[styles.info, { backgroundColor: colors.tinted }]}>
          <Ionicons name="time-outline" size={18} color={palette.teal} />
          <Text style={[type.helper, { color: colors.textMuted, flex: 1 }]}>
            We reply by email to {email}, usually within a few hours. If you&apos;re at the car right
            now, call {COMPANY_PHONE_DISPLAY}.
          </Text>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.bottomInset) }]}>
        <Button
          label="Send"
          onPress={onSend}
          disabled={!canSend}
          loading={busy}
          icon={busy ? <ActivityIndicator color={palette.white} /> : <Ionicons name="chatbubble-outline" size={18} color={palette.white} />}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 8, gap: 14 },
  tripCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1.5,
    borderRadius: radius.card,
    padding: 12,
  },
  tripThumb: { width: 48, height: 48, borderRadius: 10 },
  tripList: { gap: 6 },
  tripPick: { paddingVertical: 6 },
  messageBox: { borderRadius: radius.card, padding: 14, gap: 8, minHeight: 160 },
  messageInput: {
    minHeight: 120,
    fontFamily: fonts.semibold,
    fontSize: 16,
    lineHeight: 22,
  },
  counter: { alignSelf: 'flex-end' },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  addPhoto: {
    width: 96,
    height: 96,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  photoThumb: { width: 96, height: 96, borderRadius: 16 },
  info: {
    flexDirection: 'row',
    gap: 10,
    borderRadius: radius.card,
    padding: 14,
    alignItems: 'flex-start',
  },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.screen,
    paddingTop: 12,
  },
});