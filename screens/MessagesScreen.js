import React, { useCallback, useMemo, useState, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  SectionList,
  RefreshControl,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import {
  fonts,
  palette,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useListings } from '../context/ListingsContext';
import { useMessaging } from '../context/MessagingContext';
import Button from '../components/ui/Button';
import StateArt from '../components/states/StateArt';
import * as messagingApi from '../services/messagingApi';
import { systemLine } from '../utils/chatSystemLine';
import { resolveMediaUrl } from '../utils/mediaUrl';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'unread', label: 'Unread' },
  { key: 'hosting', label: 'Hosting' },
  { key: 'my_trips', label: 'My trips' },
];

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function formatReplyBy(ms) {
  if (!ms) return '';
  return `reply by ${formatTime(ms)}`;
}

function monthSectionLabel(ts) {
  const d = new Date(ts);
  return d.toLocaleDateString(undefined, { month: 'long' }).toUpperCase();
}

function initials(name) {
  return String(name || '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function pillColors(pill, colors) {
  if (pill === 'Request') return { bg: colors.warningTint, fg: palette.yellow };
  if (pill === 'Cancelled') return { bg: colors.errorTint, fg: colors.error };
  if (pill === 'Done') return { bg: colors.surface2, fg: colors.textSecondary };
  if (pill === 'Your trip') return { bg: colors.tinted, fg: colors.primary };
  return { bg: colors.tinted, fg: palette.deepTeal };
}

const ConversationRow = memo(function ConversationRow({
  conversation,
  currentUserId,
  colors,
  onPress,
  highlight,
}) {
  const {
    counterpart = {},
    lastMessage,
    unreadCount,
    carLabel,
    dateRangeLabel,
    statusPill,
    bookingSnapshot,
  } = conversation || {};
  const cover = bookingSnapshot?.listingCoverUri;
  const preview =
    lastMessage?.type === 'system'
      ? systemLine(lastMessage, conversation?.booking || null, conversation, currentUserId)
      : lastMessage
        ? lastMessage.senderUserId === currentUserId
          ? `You: ${lastMessage.text}`
          : lastMessage.text
        : 'Start the conversation';
  const isUnread = unreadCount > 0;
  const meta = [carLabel, dateRangeLabel].filter(Boolean).join(' · ');
  const pill = pillColors(statusPill, colors);

  return (
    <TouchableOpacity
      onPress={() => onPress(conversation)}
      activeOpacity={0.75}
      style={[styles.row, highlight && { backgroundColor: colors.warningTint }]}
    >
      <View style={styles.avatarWrap}>
        {counterpart.avatarUrl ? (
          <Image source={{ uri: resolveMediaUrl(counterpart.avatarUrl) }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder, { backgroundColor: colors.fill }]}>
            <Text style={[styles.avatarInitials, { color: colors.primary }]}>
              {initials(counterpart.fullName)}
            </Text>
          </View>
        )}
        {cover ? (
          <Image source={{ uri: resolveMediaUrl(cover) }} style={styles.carThumb} />
        ) : null}
      </View>
      <View style={styles.rowBody}>
        <View style={styles.rowHeader}>
          <Text style={[styles.name, { color: colors.text }, isUnread && styles.nameUnread]} numberOfLines={1}>
            {counterpart.fullName}
          </Text>
          <Text style={[styles.time, { color: colors.textTertiary }]}>
            {formatTime(lastMessage?.createdAt || conversation.updatedAt)}
          </Text>
        </View>
        {meta ? (
          <View style={styles.metaRow}>
            <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>
              {meta}
            </Text>
            {statusPill ? (
              <View style={[styles.pill, { backgroundColor: pill.bg }]}>
                <Text style={[styles.pillText, { color: pill.fg }]}>{statusPill}</Text>
              </View>
            ) : null}
          </View>
        ) : null}
        <Text
          style={[
            styles.preview,
            { color: isUnread ? colors.text : colors.textSecondary },
            isUnread && styles.previewUnread,
          ]}
          numberOfLines={2}
        >
          {preview}
        </Text>
      </View>
      {isUnread ? (
        <View style={[styles.unreadBadge, { backgroundColor: colors.primary }]}>
          <Text style={styles.unreadBadgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
        </View>
      ) : null}
    </TouchableOpacity>
  );
});

function groupConversations(rows, userId) {
  const needsReply = [];
  const upcoming = [];
  const buckets = new Map();
  for (const c of rows) {
    const status = c.bookingSnapshot?.status;
    if (c.role === 'host' && status === 'pending_host') {
      needsReply.push(c);
      continue;
    }
    const upcomingStatuses = new Set([
      'confirmed',
      'checkin_pending',
      'active',
      'extended',
      'extension_pending',
      'extension_declined',
      'checkout_pending',
    ]);
    if (status && upcomingStatuses.has(status)) {
      upcoming.push(c);
      continue;
    }
    const ts = c.lastMessage?.createdAt || c.updatedAt;
    const key = monthSectionLabel(ts);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(c);
  }
  const sections = [];
  if (needsReply.length) {
    sections.push({ title: 'NEEDS A REPLY', data: needsReply, kind: 'needs-reply' });
  }
  if (upcoming.length) {
    sections.push({ title: 'UPCOMING AND NOW', data: upcoming, kind: 'upcoming' });
  }
  for (const [title, data] of buckets) {
    sections.push({ title, data, kind: 'month' });
  }
  return sections;
}

export default function MessagesScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { user } = useAuth();
  const { conversations, initialLoading, refresh, inboxFilter } = useMessaging();
  const [pullRefreshing, setPullRefreshing] = useState(false);
  const [archivedCount, setArchivedCount] = useState(0);
  const [filter, setFilter] = useState(inboxFilter || 'all');

  const { getMyListings } = useListings();
  const showHostTools = getMyListings().length > 0;
  const filters = FILTERS.filter((item) => item.key !== 'hosting' || showHostTools);

  const unreadInList = useMemo(
    () => conversations.reduce((n, c) => n + (c.unreadCount || 0), 0),
    [conversations],
  );

  useFocusEffect(
    useCallback(() => {
      refresh({ filter, archived: false });
      messagingApi
        .listConversations({ archived: true, filter: 'all' })
        .then((rows) => setArchivedCount(Array.isArray(rows) ? rows.length : 0))
        .catch(() => setArchivedCount(0));
    }, [refresh, filter]),
  );

  const onFilter = useCallback(
    (key) => {
      setFilter(key);
      refresh({ filter: key, archived: false });
    },
    [refresh],
  );

  const handlePullRefresh = useCallback(async () => {
    setPullRefreshing(true);
    try {
      await refresh({ filter, archived: false });
    } finally {
      setPullRefreshing(false);
    }
  }, [refresh, filter]);

  const openConversation = useCallback(
    (conv) => {
      navigation.navigate('ChatThreadScreen', {
        conversationId: conv.id,
        counterpartName: conv.counterpart?.fullName || 'Chat',
        bookingId: conv.bookingId,
      });
    },
    [navigation],
  );

  const sections = useMemo(
    () => groupConversations(conversations, user?.id),
    [conversations, user?.id],
  );

  const renderItem = useCallback(
    ({ item, section }) => (
      <ConversationRow
        conversation={item}
        currentUserId={user?.id}
        colors={colors}
        onPress={openConversation}
        highlight={section.kind === 'needs-reply'}
      />
    ),
    [user?.id, colors, openConversation],
  );

  // Hide search/chips only when the inbox has nothing at all (not a filtered empty).
  const showInboxChrome =
    conversations.length > 0 || archivedCount > 0 || filter !== 'all';

  const ListHeader = useMemo(
    () => (
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { color: colors.text, fontFamily: fonts.display }]}>
            Messages
          </Text>
          {showHostTools ? (
            <TouchableOpacity
              onPress={() => navigation.navigate('AutomaticMessagesScreen')}
              style={[styles.iconBtn, { backgroundColor: colors.fill }]}
              accessibilityLabel="Automatic messages"
            >
              <Ionicons name="options-outline" size={22} color={colors.text} />
            </TouchableOpacity>
          ) : (
            <View style={styles.iconBtnSpacer} />
          )}
        </View>
        {showInboxChrome ? (
          <>
            <Pressable
              onPress={() => navigation.navigate('MessageSearchScreen')}
              style={[styles.searchBar, { backgroundColor: colors.fill }]}
              accessibilityRole="search"
              accessibilityLabel="Search people, cars or words"
            >
              <Ionicons name="search" size={20} color={colors.textTertiary} />
              <Text style={[styles.searchPlaceholder, { color: colors.textTertiary }]}>
                Search people, cars or words
              </Text>
            </Pressable>
            <View style={styles.chipRow}>
              {filters.map((f) => {
                const active = filter === f.key;
                const label =
                  f.key === 'unread' && unreadInList > 0 ? `${f.label} · ${unreadInList}` : f.label;
                return (
                  <TouchableOpacity
                    key={f.key}
                    onPress={() => onFilter(f.key)}
                    style={[
                      styles.chip,
                      active
                        ? { backgroundColor: colors.text }
                        : { backgroundColor: colors.surface, borderColor: colors.separator, borderWidth: 1 },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        { color: active ? colors.onPrimary : colors.text },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        ) : null}
      </View>
    ),
    [colors, showHostTools, navigation, filter, unreadInList, onFilter, filters, showInboxChrome],
  );

  const ListFooter = useMemo(
    () => archivedCount > 0 ? (
      <TouchableOpacity
        style={[styles.archivedCard, { backgroundColor: colors.tinted }]}
        onPress={() => navigation.navigate('MessagesArchivedScreen')}
        activeOpacity={0.85}
      >
        <View style={[styles.archivedIcon, { backgroundColor: colors.fill }]}>
          <Ionicons name="archive-outline" size={22} color={colors.primary} />
        </View>
        <View style={styles.archivedBody}>
          <Text style={[styles.archivedTitle, { color: colors.text }]}>
            Archived{archivedCount ? ` · ${archivedCount}` : ''}
          </Text>
          <Text style={[styles.archivedSub, { color: colors.textSecondary }]}>
            Trips older than 3 months move here. Search still finds them.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.textTertiary} />
      </TouchableOpacity>
    ) : null,
    [colors, archivedCount, navigation],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {initialLoading && conversations.length === 0 ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          renderSectionHeader={({ section }) => (
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                {section.title}
              </Text>
              {section.kind === 'needs-reply' && section.data[0]?.replyDeadlineMs ? (
                <Text style={[styles.replyBy, { color: palette.yellow }]}>
                  {formatReplyBy(section.data[0].replyDeadlineMs)}
                </Text>
              ) : null}
            </View>
          )}
          ListHeaderComponent={ListHeader}
          ListFooterComponent={ListFooter}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingBottom: 24 + insets.bottom }}
          ListEmptyComponent={
            <View style={styles.emptyWrap}>
              <StateArt name="chatbubbles-outline" />
              <Text style={[styles.emptyHeader, { color: colors.text }]}>No messages yet</Text>
              <Text style={[styles.emptyParagraph, { color: colors.textSecondary }]}>
                Chats with hosts and guests show up here.
              </Text>
              <Button label="Find a ride" onPress={() => navigation.getParent()?.navigate('HomeTab')} />
            </View>
          }
          refreshControl={
            <RefreshControl refreshing={pullRefreshing} onRefresh={handlePullRefresh} tintColor={colors.primary} />
          }
        />
      )}
    </View>
  );
}

/** Archived inbox (same rows, archived=true from API). */
export function MessagesArchivedScreen({ navigation }) {
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        setLoading(true);
        try {
          const list = await messagingApi.listConversations({ archived: true, filter: 'all' });
          if (!cancelled) setRows(Array.isArray(list) ? list : []);
        } finally {
          if (!cancelled) setLoading(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <View style={styles.archivedNav}>
        <TouchableOpacity onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={28} color={colors.primary} />
        </TouchableOpacity>
        <Text style={[styles.archivedNavTitle, { color: colors.text }]}>Archived</Text>
      </View>
      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <SectionList
          sections={[{ title: '', data: rows }]}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <ConversationRow
              conversation={item}
              currentUserId={user?.id}
              colors={colors}
              onPress={(conv) =>
                navigation.navigate('ChatThreadScreen', {
                  conversationId: conv.id,
                  counterpartName: conv.counterpart?.fullName || 'Chat',
                  bookingId: conv.bookingId,
                })
              }
            />
          )}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBlock: { paddingHorizontal: spacing.screen, paddingBottom: 8 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.fieldGap,
  },
  title: { ...type.screenTitleCompact, flex: 1 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.button,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconBtnSpacer: { width: 40 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: spacing.screen,
    height: 44,
    borderRadius: radius.button,
    marginBottom: spacing.fieldGap,
  },
  searchPlaceholder: { fontFamily: fonts.regular, fontSize: 15, flex: 1 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.button,
  },
  chipText: { fontFamily: fonts.heavy, fontSize: 13 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.screen,
    paddingTop: spacing.fieldGap,
    paddingBottom: 6,
  },
  sectionTitle: { fontFamily: fonts.heavy, fontSize: 11, letterSpacing: 0.6 },
  replyBy: { fontFamily: fonts.heavy, fontSize: 12 },
  row: {
    flexDirection: 'row',
    paddingVertical: 14,
    paddingHorizontal: spacing.screen,
    alignItems: 'flex-start',
  },
  avatarWrap: { width: 52, height: 52, marginRight: 12, position: 'relative' },
  avatar: { width: 52, height: 52, borderRadius: 26 },
  avatarPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { fontFamily: fonts.heavy, fontSize: 17 },
  carThumb: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#fff',
  },
  rowBody: { flex: 1 },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 2 },
  name: { flex: 1, fontFamily: fonts.regular, fontSize: 16, marginRight: 8 },
  nameUnread: { fontFamily: fonts.heavy },
  time: { fontFamily: fonts.regular, fontSize: 12 },
  metaRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 6 },
  meta: { flex: 1, fontFamily: fonts.regular, fontSize: 13 },
  pill: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  pillText: { fontFamily: fonts.heavy, fontSize: 11 },
  preview: { fontFamily: fonts.regular, fontSize: 14, lineHeight: 19 },
  previewUnread: { fontFamily: fonts.heavy },
  unreadBadge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 6,
    marginTop: 4,
  },
  unreadBadgeText: { color: '#fff', fontFamily: fonts.heavy, fontSize: 12 },
  archivedCard: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: spacing.screen,
    marginTop: spacing.sectionGap,
    padding: spacing.fieldGap,
    borderRadius: radius.card,
    ...shadow.card,
  },
  archivedIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  archivedBody: { flex: 1 },
  archivedTitle: { fontFamily: fonts.heavy, fontSize: 16 },
  archivedSub: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  loaderWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyWrap: { padding: 40, alignItems: 'center' },
  emptyHeader: { fontFamily: fonts.heavy, fontSize: 18, marginBottom: 8 },
  emptyParagraph: { fontFamily: fonts.regular, fontSize: 14, textAlign: 'center' },
  archivedNav: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.screen,
    paddingVertical: 8,
    gap: 8,
  },
  archivedNavTitle: { fontFamily: fonts.heavy, fontSize: 18 },
});