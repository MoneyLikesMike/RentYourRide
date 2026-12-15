import React, { useCallback, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, Linking } from 'react-native';
import { useRoute, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import { palette, radius, shadow, spacing, type, useThemeColors } from '../constants/theme';
import { COMPANY_PHONE_DISPLAY, COMPANY_PHONE_TEL } from '../constants/companyContact';
import { getBooking, reportBreakdown } from '../services/bookingsApi';
import { tripCardTitle } from '../utils/activeGuestTrip';
import { openBookingChat } from '../utils/openBookingChat';

const ISSUES = [
  { key: 'keys', label: "I can't get the keys or into the car", icon: 'key-outline' },
  { key: 'find', label: "I can't find the car", icon: 'location-outline' },
  { key: 'late', label: "I'm going to be late", icon: 'time-outline' },
  { key: 'longer', label: 'I need the ride longer', icon: 'calendar-outline' },
  { key: 'wrong', label: "Something's wrong with the car", icon: 'warning-outline' },
  { key: 'accident', label: 'Accident or breakdown', icon: 'car-sport-outline', accent: true },
];

export default function HelpThisTripScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const route = useRoute();
  const bookingId = route.params?.bookingId;
  const [booking, setBooking] = useState(route.params?.booking || null);

  useFocusEffect(
    useCallback(() => {
      if (!bookingId) return undefined;
      let cancelled = false;
      (async () => {
        try {
          const row = await getBooking(bookingId);
          if (!cancelled) setBooking(row);
        } catch {
          // keep snapshot
        }
      })();
      return () => {
        cancelled = true;
      };
    }, [bookingId]),
  );

  const photo =
    booking?.listingSnapshot?.coverPhotoUrl || booking?.listingSnapshot?.photos?.[0];

  const onIssue = (issue) => {
    if (issue.key === 'accident') {
      if (bookingId) reportBreakdown(bookingId).catch(() => {});
      navigation.navigate('AccidentBreakdownScreen', { bookingId });
      return;
    }
    if (issue.key === 'longer') {
      navigation.navigate('GuestBookingDetailsScreen', { bookingId });
      return;
    }
    navigation.navigate('MessageUsScreen', {
      bookingId,
      booking,
      prefilledTopic: 'A trip',
      prefilledMessage: issue.label,
    });
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ScreenHeader title="This trip" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}>
        <View style={styles.tripHead}>
          {photo ? <Image source={{ uri: photo }} style={styles.thumb} /> : null}
          <View style={styles.tripText}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>{tripCardTitle(booking)}</Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>Your active trip</Text>
          </View>
        </View>

        <Text style={[type.buttonSmall, { color: colors.textSecondary }]}>What&apos;s going on?</Text>
        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          {ISSUES.map((issue, index) => (
            <Pressable
              key={issue.key}
              accessibilityRole="button"
              onPress={() => onIssue(issue)}
              style={[
                styles.issueRow,
                index > 0 && { borderTopColor: colors.separator, borderTopWidth: 1 },
              ]}
            >
              <Ionicons
                name={issue.icon}
                size={22}
                color={issue.accent ? palette.yellow : palette.teal}
              />
              <Text style={[type.body, { color: colors.text, flex: 1 }]}>{issue.label}</Text>
              <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => openBookingChat(navigation, bookingId)}
            style={styles.contactRow}
          >
            <Ionicons name="chatbubble-outline" size={22} color={palette.teal} />
            <View style={{ flex: 1 }}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Message your host</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>Usually the fastest fix</Text>
            </View>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(COMPANY_PHONE_TEL)}
            style={[styles.contactRow, { borderTopColor: colors.separator, borderTopWidth: 1 }]}
          >
            <Ionicons name="call-outline" size={22} color={palette.teal} />
            <View style={{ flex: 1 }}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Call Rent Your Ride</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>{COMPANY_PHONE_DISPLAY}</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 8, gap: spacing.sectionGap },
  tripHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  thumb: { width: 56, height: 56, borderRadius: 12 },
  tripText: { flex: 1, gap: 2 },
  card: { borderRadius: radius.card, paddingHorizontal: 16 },
  issueRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  contactRow: { flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14 },
});