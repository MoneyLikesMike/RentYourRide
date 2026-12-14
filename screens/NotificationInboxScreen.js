import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import IconButton from '../components/ui/IconButton';
import {
  fonts,
  radius,
  shadow,
  spacing,
  type,
  useThemeColors,
} from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import {
  getInAppNotificationUnreadCount,
  listInAppNotifications,
  markAllInAppNotificationsRead,
  markInAppNotificationRead,
} from '../services/usersApi';
import { openBookingPush } from '../navigation/navigationRef';
import { bookingPushRoute } from '../utils/bookingPushRoute';
import {
  countUnreadNotifications,
  formatNotificationTime,
  inAppRowToPushData,
  notificationSectionKey,
  notificationTone,
  notificationTypeIcon,
} from '../utils/inAppNotifications';
import { presentInboxText, presentInboxTitle } from '../utils/inboxDisplay';

function InboxRow({ item, colors, onPress, isLast }) {
  const unread = !item.readAt;
  const iconName = notificationTypeIcon(item.type);
  const late = notificationTone(item.type) === 'late';
  return (
    <>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>
        {unread ? (
          <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
        ) : (
          <View style={styles.unreadSpacer} />
        )}
        <View style={[styles.iconTile, { backgroundColor: late ? colors.lateBg : colors.tinted }]}>
          <Ionicons name={iconName} size={20} color={late ? colors.lateInk : colors.primary} />
        </View>
        <View style={styles.rowBody}>
          <Text style={[styles.rowTitle, { color: colors.text }]} numberOfLines={2}>
            {presentInboxTitle(item.title, item.type, item.body)}
          </Text>
          <Text style={[styles.rowSubtitle, { color: colors.textSecondary }]} numberOfLines={2}>
            {presentInboxText(item.body)}
          </Text>
        </View>
        <Text style={[styles.rowTime, { color: colors.textTertiary }]}>
          {formatNotificationTime(item.createdAt)}
        </Text>
      </Pressable>
      {isLast ? null : (
        <View style={[styles.rowDivider, { backgroundColor: colors.separator }]} />
      )}
    </>
  );
}

export default function NotificationInboxScreen({ navigation }) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { isAuthenticated, isReady } = useAuth();
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [markingAll, setMarkingAll] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const load = useCallback(async () => {
    if (!isAuthenticated || !isReady) {
      setRows([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [list, countRes] = await Promise.all([
        listInAppNotifications(),
        getInAppNotificationUnreadCount().catch(() => null),
      ]);
      const items = Array.isArray(list) ? list : list?.items || [];
      setRows(items);
      const fromApi = typeof countRes?.count === 'number' ? countRes.count : null;
      setUnreadCount(fromApi ?? countUnreadNotifications(items));
    } catch {
      setRows([]);
      setUnreadCount(0);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, isReady]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const sections = useMemo(() => {
    const today = [];
    const earlier = [];
    for (const item of rows) {
      if (notificationSectionKey(item.createdAt) === 'today') today.push(item);
      else earlier.push(item);
    }
    return [
      { key: 'today', title: 'Today', data: today },
      { key: 'earlier', title: 'Earlier', data: earlier },
    ].filter((s) => s.data.length > 0);
  }, [rows]);

  const onMarkAllRead = async () => {
    if (markingAll || unreadCount === 0) return;
    setMarkingAll(true);
    try {
      await markAllInAppNotificationsRead();
      const readAt = Date.now();
      setRows((prev) => prev.map((r) => ({ ...r, readAt: r.readAt || readAt })));
      setUnreadCount(0);
    } catch {
      /* ignore */
    } finally {
      setMarkingAll(false);
    }
  };

  const onRowPress = async (item) => {
    if (!item.readAt) {
      try {
        await markInAppNotificationRead(item.id);
      } catch {
        /* ignore */
      }
      setRows((prev) =>
        prev.map((r) => (r.id === item.id ? { ...r, readAt: Date.now() } : r)),
      );
      setUnreadCount((n) => Math.max(0, n - 1));
    }
    const data = inAppRowToPushData(item);
    if (data && bookingPushRoute(data)) {
      openBookingPush(data);
    }
  };

  const newLabel = unreadCount === 1 ? '1 new' : `${unreadCount} new`;

  return (
    <View style={[styles.screen, { backgroundColor: colors.surface2 }]}>
      <View style={[styles.headerBar, { backgroundColor: colors.surface, paddingTop: insets.top }]}>
        <View style={styles.headerRow}>
          <IconButton onPress={() => navigation.goBack()} accessibilityLabel="Back" />
          <Text style={[styles.headerTitle, { color: colors.text }]} accessibilityRole="header">
            Notifications
          </Text>
          <IconButton
            icon="options-outline"
            accessibilityLabel="Notification settings"
            onPress={() => navigation.navigate('NotificationsScreen')}
          />
        </View>
      </View>

      <View style={[styles.toolbar, { backgroundColor: colors.surface }]}>
        <Text style={[styles.newCount, { color: colors.textSecondary }]}>
          {unreadCount > 0 ? newLabel : 'All caught up'}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: unreadCount === 0 || markingAll }}
          disabled={unreadCount === 0 || markingAll}
          onPress={() => void onMarkAllRead()}
          hitSlop={8}
        >
          <Text
            style={[
              type.linkSmall,
              {
                color: unreadCount > 0 ? colors.link : colors.textTertiary,
              },
            ]}
          >
            {markingAll ? 'Updating…' : 'Mark all read'}
          </Text>
        </Pressable>
      </View>

      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
        >
          {sections.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.surface }, shadow.card]}>
              <Text style={[type.body, { color: colors.textSecondary, textAlign: 'center' }]}>
                When something happens on a trip or in your account, you'll see it here.
              </Text>
            </View>
          ) : (
            sections.map((section) => (
              <View key={section.key} style={styles.sectionBlock}>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title}</Text>
                <View style={[styles.card, { backgroundColor: colors.surface }, shadow.card]}>
                  {section.data.map((item, index) => (
                    <InboxRow
                      key={item.id}
                      item={item}
                      colors={colors}
                      isLast={index === section.data.length - 1}
                      onPress={() => void onRowPress(item)}
                    />
                  ))}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  headerBar: {
    paddingHorizontal: spacing.screen,
  },
  headerRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontFamily: fonts.heavy,
    fontSize: 16,
    textAlign: 'center',
    flex: 1,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.screen,
    paddingBottom: 12,
    paddingTop: 4,
  },
  newCount: {
    fontFamily: fonts.semibold,
    fontSize: 14,
  },
  scroll: {
    paddingHorizontal: spacing.screen,
    paddingTop: 8,
  },
  sectionBlock: {
    marginBottom: spacing.sectionGap,
  },
  sectionTitle: {
    fontFamily: fonts.bold,
    fontSize: 15,
    marginBottom: 10,
  },
  card: {
    borderRadius: radius.card,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  emptyCard: {
    borderRadius: radius.card,
    padding: 24,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    gap: 10,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 18,
  },
  unreadSpacer: {
    width: 8,
  },
  iconTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBody: {
    flex: 1,
    minWidth: 0,
    paddingRight: 4,
  },
  rowTitle: {
    fontFamily: fonts.bold,
    fontSize: 16,
    marginBottom: 4,
  },
  rowSubtitle: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 18,
  },
  rowTime: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    marginTop: 2,
    maxWidth: 72,
    textAlign: 'right',
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 62,
  },
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});