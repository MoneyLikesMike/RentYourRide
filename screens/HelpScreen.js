import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  Pressable,
  Linking,
  Image,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import ScreenHeader from '../components/ui/ScreenHeader';
import Button from '../components/ui/Button';
import {
  fonts,
  palette,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { HELP_TOPICS, SUPPORT_EMAIL } from '../constants/helpTopics';
import { COMPANY_PHONE_DISPLAY, COMPANY_PHONE_TEL } from '../constants/companyContact';
import { listHelpArticles } from '../services/articlesApi';
import { listBookings } from '../services/bookingsApi';
import { pickLiveGuestTrip, tripCardTitle } from '../utils/activeGuestTrip';

export default function HelpScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [articles, setArticles] = useState([]);
  const [articlesReady, setArticlesReady] = useState(false);
  const [liveTrip, setLiveTrip] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const [rows, bookings] = await Promise.all([
            listHelpArticles({ limit: 40 }),
            listBookings('guest').catch(() => []),
          ]);
          if (!cancelled) {
            setArticles(Array.isArray(rows) ? rows : []);
            setLiveTrip(pickLiveGuestTrip(bookings));
          }
        } catch {
          if (!cancelled) {
            setArticles([]);
            setLiveTrip(null);
          }
        } finally {
          if (!cancelled) setArticlesReady(true);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  const popular = useMemo(() => (articles || []).slice(0, 4), [articles]);
  const filteredPopular = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return popular;
    return articles.filter(
      (a) =>
        a.title?.toLowerCase().includes(q) ||
        a.summary?.toLowerCase().includes(q),
    );
  }, [articles, popular, query]);

  const onTopic = (topic) => {
    navigation.navigate('HelpTopicScreen', { topic });
  };

  const messageUsNote = (
    <Text style={[type.body, { color: colors.textSecondary }]}>
      Nothing here yet — use Message us below and we'll help.
    </Text>
  );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <View style={{ backgroundColor: colors.surface }}>
        <ScreenHeader onBack={() => navigation.goBack()} />
      </View>
      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[type.screenTitleCompact, { color: colors.text }]}>How can we help?</Text>
        <View style={[styles.search, { backgroundColor: colors.fill }]}>
          <Ionicons name="search" size={20} color={colors.textTertiary} />
          <TextInput
            accessibilityLabel="Search help"
            placeholder="Search help"
            placeholderTextColor={colors.textTertiary}
            value={query}
            onChangeText={setQuery}
            style={[styles.searchInput, { color: colors.text }]}
          />
        </View>

        {liveTrip ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('HelpThisTripScreen', { bookingId: liveTrip.id, booking: liveTrip })}
            style={[styles.tripNow, { backgroundColor: colors.dark }]}
          >
            <Image
              source={{
                uri:
                  liveTrip.listingSnapshot?.coverPhotoUrl ||
                  liveTrip.listingSnapshot?.photos?.[0],
              }}
              style={styles.tripThumb}
            />
            <View style={styles.tripBody}>
              <Text style={[type.fieldLabel, { color: palette.teal }]}>ON A TRIP NOW</Text>
              <Text style={[type.buttonSmall, { color: colors.onDark }]} numberOfLines={1}>
                {tripCardTitle(liveTrip)}
              </Text>
              <Text style={[type.helper, { color: colors.heroTextSecondary }]}>Get help with this trip</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.heroTextSecondary} />
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('AccidentBreakdownScreen', { bookingId: liveTrip?.id })}
          style={[styles.accident, { backgroundColor: colors.errorTint }]}
        >
          <Ionicons name="warning" size={22} color={palette.error} />
          <View style={styles.accidentText}>
            <Text style={[type.buttonSmall, { color: colors.text }]}>Accident or breakdown</Text>
            <Text style={[type.helper, { color: colors.textSecondary }]}>What to do right now</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
        </Pressable>

        <View style={styles.topicGrid}>
          {HELP_TOPICS.map((topic) => (
            <Pressable
              key={topic.id}
              accessibilityRole="button"
              onPress={() => onTopic(topic)}
              style={[styles.topicCard, shadow.card, { backgroundColor: colors.surface }]}
            >
              <View style={[styles.topicIcon, { backgroundColor: colors.tinted }]}>
                <Ionicons name={topic.icon} size={20} color={palette.teal} />
              </View>
              <Text style={[type.linkSmall, styles.topicLabel, { color: colors.text }]}>{topic.title}</Text>
            </Pressable>
          ))}
        </View>

        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <Text style={[type.buttonSmall, { color: colors.text }]}>Popular</Text>
          {!articlesReady ? (
            <ActivityIndicator color={palette.teal} style={{ marginVertical: 16 }} />
          ) : filteredPopular.length === 0 ? (
            messageUsNote
          ) : (
            filteredPopular.map((article, index) => (
              <Pressable
                key={article.id || article.slug}
                accessibilityRole="button"
                onPress={() =>
                  navigation.navigate('HelpArticleScreen', {
                    article,
                    topicTitle: article.category === 'help' ? 'Help' : article.category,
                  })
                }
                style={[
                  styles.articleRow,
                  index > 0 && { borderTopColor: colors.separator, borderTopWidth: 1 },
                ]}
              >
                <Text style={[type.body, { color: colors.text, flex: 1 }]}>{article.title}</Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </Pressable>
            ))
          )}
        </View>

        <Text style={[type.buttonSmall, { color: colors.text }]}>Still need help?</Text>
        <View style={[styles.card, shadow.card, { backgroundColor: colors.surface }]}>
          <View style={styles.contactRow}>
            <Ionicons name="chatbubble-ellipses-outline" size={22} color={palette.teal} />
            <View style={styles.contactText}>
              <Text style={[type.buttonSmall, { color: colors.text }]}>Message us</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>
                We reply by email, usually within a few hours
              </Text>
            </View>
            <Button
              label="Start"
              variant="outline"
              onPress={() => navigation.navigate('MessageUsScreen', { bookingId: liveTrip?.id, booking: liveTrip })}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
            style={[styles.contactRow, { borderTopColor: colors.separator, borderTopWidth: 1 }]}
          >
            <Ionicons name="mail-outline" size={22} color={palette.teal} />
            <Text style={[type.body, { color: colors.text, flex: 1 }]}>{SUPPORT_EMAIL}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => Linking.openURL(COMPANY_PHONE_TEL)}
            style={[styles.contactRow, { borderTopColor: colors.separator, borderTopWidth: 1 }]}
          >
            <Ionicons name="call-outline" size={22} color={palette.teal} />
            <View style={{ flex: 1 }}>
              <Text style={[type.body, { color: colors.text }]}>{COMPANY_PHONE_DISPLAY}</Text>
              <Text style={[type.helper, { color: colors.textSecondary }]}>for trips happening now</Text>
            </View>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scroll: { paddingHorizontal: spacing.screen, paddingTop: 4, gap: spacing.sectionGap },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.field,
    paddingHorizontal: 14,
    gap: 8,
    minHeight: 48,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.semibold,
    fontSize: 16,
    paddingVertical: 10,
  },
  tripNow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.card,
    padding: 14,
  },
  tripThumb: { width: 52, height: 52, borderRadius: 12, backgroundColor: '#ccc' },
  tripBody: { flex: 1, gap: 2 },
  accident: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.card,
    padding: 14,
  },
  accidentText: { flex: 1, gap: 2 },
  topicGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  topicCard: {
    width: '48%',
    borderRadius: radius.card,
    padding: 14,
    gap: 10,
    minHeight: 104,
  },
  topicIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topicLabel: { lineHeight: 18 },
  card: { borderRadius: radius.card, padding: 16, gap: 10 },
  articleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  contactText: { flex: 1, gap: 2 },
});