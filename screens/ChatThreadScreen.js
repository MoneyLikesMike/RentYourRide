import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { uiScale } from '../utils/uiScale';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Pressable,
  Image,
  Dimensions,
  FlatList,
  TextInput,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
} from 'react-native';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Svg, Path, Circle, Rect } from 'react-native-svg';
import * as ImagePicker from 'expo-image-picker';
import { COLORS } from '../constants/colors';
import { FONTS } from '../constants/fonts';
import { useAuth } from '../context/AuthContext';
import { useMessaging } from '../context/MessagingContext';
import * as messagingApi from '../services/messagingApi';
import { isRemoteBookingId } from '../utils/bookingId';
import { mapMessagingError } from '../utils/openBookingChat';
import {
  chatMediaLockMessage,
  isChatMediaUnlocked,
} from '../utils/chatCapabilities';
import {
  navigateToUserProfile,
  navigateToVehicleDetail,
} from '../utils/navigateRootStack';
import { resolveMediaUrl } from '../utils/mediaUrl';
import { formatAddressLine } from '../utils/formatAddress';
import * as bookingsApi from '../services/bookingsApi';
import { listingFromBookingSnapshot } from '../utils/bookingListing';
import ChatOptionsSheet from '../components/messaging/ChatOptionsSheet';
import { fonts, palette, radius, useThemeColors } from '../constants/theme';
import useTripBooking from '../components/trips/useTripBooking';
import { formatZoneWhen } from '../utils/guestPickupTimes';

function systemLine(item, booking, conversation, userId) {
  const text = String(item?.text || '');
  const asked = item?.metadata?.event === 'extension_requested' || /Host approval is required/i.test(text);
  if (!asked) return text;
  const isGuest = conversation?.role === 'guest' || conversation?.guestUserId === userId;
  const end = Number(item?.metadata?.newEndMs || booking?.extension?.newEndMs);
  const when = Number.isFinite(end) && end > 0
    ? formatZoneWhen(end, booking?.bookingDates?.timeZone)
    : null;
  const date = when ? `${when.monthShort} ${when.day}` : 'the new return';
  const name = String(conversation?.counterpart?.fullName || '').trim().split(' ')[0];
  if (isGuest) return `You asked to extend to ${date} · waiting for ${name || 'your host'}`;
  return `${name || 'Your guest'} asked to extend to ${date}`;
}

const OFF_PLATFORM_RE =
  /\b(e[-\s]?transfer|interac|cash|paypal|venmo|wire(?:\s+transfer)?)\b/i;

/** Live typing indicators need a WebSocket channel; we only poll today. */

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const scale = uiScale;
const POLL_INTERVAL_MS = 6000;
const MAX_BUBBLE_IMAGE = Math.min(220 * scale, SCREEN_WIDTH * 0.62);

/**
 * Resolve expo-blur behind try/catch. SharedBrowseScreens imports this screen on
 * every cold start; a missing ExpoBlurView native module must not abort launch.
 */
let AttachMenuBlur = function AttachMenuBlurFallback({ style, children }) {
  return <View style={[style, { backgroundColor: 'rgba(255,255,255,0.92)' }]}>{children}</View>;
};
try {
  // eslint-disable-next-line global-require
  AttachMenuBlur = require('expo-blur').BlurView;
} catch (_) {
  /* keep solid fallback */
}

function BackIcon() {
  return (
    <Svg width={22 * scale} height={22 * scale} viewBox="0 0 48 48" fill="none">
      <Path
        d="M31 8L17 24L31 40"
        stroke="#3AAFA9"
        strokeWidth={4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function SendIcon({ disabled }) {
  return (
    <Svg width={22 * scale} height={22 * scale} viewBox="0 0 24 24" fill="none">
      <Path
        d="M22 2L11 13"
        stroke={disabled ? 'rgba(255,255,255,0.5)' : '#fff'}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M22 2L15 22L11 13L2 9L22 2Z"
        stroke={disabled ? 'rgba(255,255,255,0.5)' : '#fff'}
        strokeWidth={2.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function AttachIcon({ locked, open }) {
  const color = locked ? 'rgba(14,38,43,0.28)' : COLORS.GREENY_BLUE_TWO;
  return (
    <Svg
      width={24 * scale}
      height={24 * scale}
      viewBox="0 0 24 24"
      fill="none"
      style={open ? { transform: [{ rotate: '45deg' }] } : undefined}
    >
      <Path
        d="M12 5v14M5 12h14"
        stroke={color}
        strokeWidth={2.5}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function CameraMenuIcon() {
  return (
    <View style={[styles.menuIconCircle, styles.menuIconCamera]}>
      <Svg width={22 * scale} height={22 * scale} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.2l1.1-1.6A1.5 1.5 0 0 1 10 3.8h4a1.5 1.5 0 0 1 1.2.6L16.3 6h1.2A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z"
          stroke="#fff"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
        <Circle cx={12} cy={12.5} r={3.2} stroke="#fff" strokeWidth={1.6} />
      </Svg>
    </View>
  );
}

function PhotosMenuIcon() {
  return (
    <View style={[styles.menuIconCircle, styles.menuIconPhotos]}>
      <Svg width={20 * scale} height={20 * scale} viewBox="0 0 24 24" fill="none">
        <Rect x={3} y={5} width={14} height={14} rx={2.5} stroke="#fff" strokeWidth={1.7} />
        <Rect x={7} y={3} width={14} height={14} rx={2.5} stroke="#fff" strokeWidth={1.7} />
      </Svg>
    </View>
  );
}

function formatTime(ts) {
  const d = new Date(ts);
  const hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const h12 = ((hours + 11) % 12) + 1;
  return `${h12}:${mins} ${suffix}`;
}

function dayLabel(ts) {
  const d = new Date(ts);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const sameDay = (a, b) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, today)) return 'Today';
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function messageImageUrl(msg) {
  const metaUrl = msg?.metadata?.imageUrl;
  if (typeof metaUrl === 'string' && metaUrl) return resolveMediaUrl(metaUrl);
  if (msg?.type === 'image' && msg?.text && /^https?:\/\//i.test(msg.text)) {
    return resolveMediaUrl(msg.text);
  }
  return null;
}

/** Insert day separators as pseudo-messages between real messages. */
function withDaySeparators(messages) {
  if (!messages?.length) return [];
  const out = [];
  let lastDay = '';
  for (const msg of messages) {
    const label = dayLabel(msg.createdAt);
    if (label !== lastDay) {
      out.push({ type: 'day-separator', id: `sep-${msg.id}`, label, createdAt: msg.createdAt });
      lastDay = label;
    }
    out.push(msg);
  }
  return out;
}

export default function ChatThreadScreen({ navigation, route }) {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { markRead, applySentMessage, refresh } = useMessaging();

  const paramConversationId = route.params?.conversationId;
  const paramBookingId = route.params?.bookingId;
  const tripForThread = useTripBooking(paramBookingId);
  const paramCounterpartName = route.params?.counterpartName || 'Message';

  const [conversationId, setConversationId] = useState(paramConversationId || null);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(null);
  const [attachMenuOpen, setAttachMenuOpen] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [savedReplies, setSavedReplies] = useState([]);
  const colors = useThemeColors();
  const listRef = useRef(null);
  const pollTimerRef = useRef(null);
  const messageCountRef = useRef(0);
  const shouldStickToBottomRef = useRef(true);
  const scrollRetryTimersRef = useRef([]);

  const clearScrollRetries = useCallback(() => {
    scrollRetryTimersRef.current.forEach(clearTimeout);
    scrollRetryTimersRef.current = [];
  }, []);

  /** Keep the thread pinned to the newest message (open / send / image load). */
  const scrollToLatest = useCallback((animated = false) => {
    const list = listRef.current;
    if (!list) return;
    requestAnimationFrame(() => {
      list.scrollToEnd({ animated });
    });
  }, []);

  const stickToLatest = useCallback(() => {
    shouldStickToBottomRef.current = true;
    clearScrollRetries();
    scrollToLatest(false);
    // Images / fonts can grow content after the first layout — retry briefly.
    [50, 150, 350, 700].forEach((ms) => {
      const id = setTimeout(() => {
        if (shouldStickToBottomRef.current) scrollToLatest(false);
      }, ms);
      scrollRetryTimersRef.current.push(id);
    });
  }, [clearScrollRetries, scrollToLatest]);

  const bookingStatus = conversation?.bookingSnapshot?.status;
  const viewerRole = conversation?.role;
  const showOffPlatformTip = OFF_PLATFORM_RE.test(draft);

  useEffect(() => {
    if (viewerRole !== 'host') {
      setSavedReplies([]);
      return;
    }
    let cancelled = false;
    messagingApi
      .getHostMessagingSettings()
      .then((data) => {
        if (!cancelled) setSavedReplies(Array.isArray(data?.savedReplies) ? data.savedReplies : []);
      })
      .catch(() => {
        if (!cancelled) setSavedReplies([]);
      });
    return () => {
      cancelled = true;
    };
  }, [viewerRole]);

  const insertSavedReply = useCallback(() => {
    if (!savedReplies.length) {
      Alert.alert('No saved replies', 'Add some under Automatic messages on the Messages tab.');
      return;
    }
    Alert.alert(
      'Saved replies',
      'Choose a reply to insert',
      [
        ...savedReplies.slice(0, 6).map((r) => ({
          text: r.title,
          onPress: () => setDraft(r.text),
        })),
        { text: 'Cancel', style: 'cancel' },
      ],
    );
  }, [savedReplies]);
  const quickReplies = useMemo(() => {
    const active = new Set([
      'pending_host',
      'confirmed',
      'checkin_pending',
      'active',
      'checkout_pending',
      'extended',
      'extension_pending',
      'extension_declined',
    ]);
    if (!active.has(bookingStatus)) return [];
    if (viewerRole === 'host') {
      if (bookingStatus === 'pending_host') {
        return ['Thanks for your interest!', 'Happy to host you.'];
      }
      return ['See you at pickup!', 'Let me know if you need anything.'];
    }
    if (bookingStatus === 'pending_host') {
      return ['Looking forward to the trip!', 'Is pickup flexible?'];
    }
    return ['On my way!', 'Thanks!'];
  }, [viewerRole, bookingStatus]);
  const mediaUnlocked =
    conversation?.mediaUnlocked === true || isChatMediaUnlocked(bookingStatus);
  const counterpartLastReadAt = conversation?.counterpartLastReadAt ?? null;

  const lastMineMessageId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.type === 'system' || m.type === 'day-separator') continue;
      if (m.pending) continue;
      if (m.senderUserId === user?.id) return m.id;
    }
    return null;
  }, [messages, user?.id]);

  const bootstrap = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      if (paramBookingId && !isRemoteBookingId(paramBookingId)) {
        throw new Error(mapMessagingError(null, paramBookingId));
      }
      if (paramConversationId && !isRemoteBookingId(paramConversationId)) {
        throw new Error('Invalid conversation. Go back and open the thread from Messages.');
      }
      let convId = paramConversationId;
      let conv = null;
      if (!convId && paramBookingId) {
        conv = await messagingApi.findOrCreateForBooking(paramBookingId);
        convId = conv?.id;
        setConversationId(convId);
      } else if (convId) {
        conv = await messagingApi.getConversation(convId);
      }
      if (!convId) throw new Error('Could not open conversation');
      setConversation(conv);
      const page = await messagingApi.listMessages(convId, { take: 50 });
      const nextMessages = page.messages || [];
      setMessages(nextMessages);
      messageCountRef.current = nextMessages.length;
      shouldStickToBottomRef.current = true;
      setHasMore(!!page.hasMore);
      await messagingApi.markConversationRead(convId).catch(() => {});
      markRead(convId);
    } catch (e) {
      setError(mapMessagingError(e, paramBookingId));
    } finally {
      setLoading(false);
    }
  }, [paramConversationId, paramBookingId, markRead]);

  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  // After the list mounts with messages, pin to the newest (re-open / first open).
  useEffect(() => {
    if (loading || error || !messages.length) return undefined;
    stickToLatest();
    return clearScrollRetries;
  }, [loading, conversationId, stickToLatest, clearScrollRetries]);

  useEffect(() => () => clearScrollRetries(), [clearScrollRetries]);

  // Poll for new messages + booking unlock / read receipts while thread is open
  useEffect(() => {
    if (!conversationId) return undefined;
    pollTimerRef.current = setInterval(async () => {
      try {
        const [page, conv] = await Promise.all([
          messagingApi.listMessages(conversationId, { take: 50 }),
          messagingApi.getConversation(conversationId).catch(() => null),
        ]);
        if (conv) setConversation(conv);
        setMessages((prev) => {
          const prevIds = new Set(prev.map((m) => m.id));
          const merged = [...prev];
          let changed = false;
          for (const m of page.messages || []) {
            if (!prevIds.has(m.id)) {
              merged.push(m);
              changed = true;
            }
          }
          if (!changed) return prev;
          merged.sort((a, b) => a.createdAt - b.createdAt);
          messageCountRef.current = merged.length;
          shouldStickToBottomRef.current = true;
          return merged;
        });
        setHasMore((prev) => {
          const next = !!page.hasMore;
          return prev === next ? prev : next;
        });
        messagingApi.markConversationRead(conversationId).catch(() => {});
      } catch {
        /* keep last known state */
      }
    }, POLL_INTERVAL_MS);
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [conversationId]);

  const loadOlder = useCallback(async () => {
    if (!conversationId || !hasMore || messages.length === 0) return;
    const before = messages[0]?.createdAt;
    try {
      const page = await messagingApi.listMessages(conversationId, {
        take: 50,
        before,
      });
      if (!page.messages?.length) return;
      setMessages((prev) => [...page.messages, ...prev]);
      setHasMore(!!page.hasMore);
    } catch {
      /* ignore */
    }
  }, [conversationId, hasMore, messages]);

  const openCounterpartProfile = useCallback(() => {
    const c = conversation?.counterpart;
    if (!c?.id) return;
    navigateToUserProfile(navigation, {
      profileUser: {
        userId: c.id,
        displayName: c.fullName,
        photoUri: c.avatarUrl,
      },
    });
  }, [conversation?.counterpart, navigation]);

  const openListing = useCallback(async () => {
    const snap = conversation?.bookingSnapshot;
    let listingId = snap?.listingId;
    let title = snap?.listingTitle || 'Vehicle';

    if (!listingId && conversation?.bookingId) {
      try {
        const booking = await bookingsApi.getBooking(conversation.bookingId);
        const fromBooking = listingFromBookingSnapshot(booking);
        listingId = fromBooking?.id ?? booking?.listingId ?? null;
        title = fromBooking?.title || title;
      } catch {
        /* fall through */
      }
    }

    if (!listingId) {
      Alert.alert('Listing unavailable', 'Could not open this vehicle right now.');
      return;
    }
    navigateToVehicleDetail(navigation, { id: listingId, title });
  }, [conversation?.bookingSnapshot, conversation?.bookingId, navigation]);

  const openTripDetails = useCallback(() => {
    const bookingId = conversation?.bookingId || conversation?.bookingSnapshot?.id;
    if (!bookingId) {
      Alert.alert('Trip unavailable', 'Could not open this trip right now.');
      return;
    }
    const screen =
      conversation?.role === 'host' ? 'HostBookingDetailsScreen' : 'GuestBookingDetailsScreen';
    navigation.navigate(screen, { bookingId });
  }, [conversation?.bookingId, conversation?.bookingSnapshot?.id, conversation?.role, navigation]);

  const closeAttachMenu = useCallback(() => setAttachMenuOpen(false), []);

  const toggleAttachMenu = useCallback(() => {
    setAttachMenuOpen((open) => {
      const next = !open;
      // Anchor menu above composer; dismiss keyboard so Camera/Photos stay on-screen.
      if (next) Keyboard.dismiss();
      return next;
    });
  }, []);

  const handleSend = useCallback(async () => {
    const text = draft.trim();
    if (!text || sending || !conversationId) return;
    setSending(true);
    const tempId = `temp_${Date.now()}`;
    const optimistic = {
      id: tempId,
      conversationId,
      senderUserId: user?.id ?? null,
      type: 'text',
      text,
      createdAt: Date.now(),
      pending: true,
    };
    setMessages((prev) => [...prev, optimistic]);
    messageCountRef.current += 1;
    shouldStickToBottomRef.current = true;
    setDraft('');
    try {
      const saved = await messagingApi.sendMessage(conversationId, text);
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? { ...saved, pending: false } : m)),
      );
      applySentMessage(conversationId, saved);
      refresh();
      stickToLatest();
    } catch (e) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(text);
      Alert.alert('Could not send', e?.message || 'Try again.');
    } finally {
      setSending(false);
    }
  }, [draft, sending, conversationId, user?.id, applySentMessage, refresh, stickToLatest]);

  const uploadPhoto = useCallback(
    async (asset) => {
      if (!conversationId || !asset?.uri) return;
      setSending(true);
      const tempId = `temp_img_${Date.now()}`;
      const optimistic = {
        id: tempId,
        conversationId,
        senderUserId: user?.id ?? null,
        type: 'image',
        text: 'Photo',
        metadata: { imageUrl: asset.uri },
        createdAt: Date.now(),
        pending: true,
      };
      setMessages((prev) => [...prev, optimistic]);
      messageCountRef.current += 1;
      shouldStickToBottomRef.current = true;
      try {
        const saved = await messagingApi.sendPhotoMessage(conversationId, {
          uri: asset.uri,
          name: `chat-${Date.now()}.jpg`,
          type: asset.mimeType || 'image/jpeg',
        });
        setMessages((prev) =>
          prev.map((m) => (m.id === tempId ? { ...saved, pending: false } : m)),
        );
        applySentMessage(conversationId, saved);
        refresh();
        stickToLatest();
        const conv = await messagingApi.getConversation(conversationId).catch(() => null);
        if (conv) setConversation(conv);
      } catch (e) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        Alert.alert('Could not send photo', e?.message || 'Try again.');
      } finally {
        setSending(false);
      }
    },
    [conversationId, user?.id, applySentMessage, refresh, stickToLatest],
  );

  const shareLocation = useCallback(async () => {
    closeAttachMenu();
    if (!mediaUnlocked) {
      Alert.alert('Location locked', chatMediaLockMessage(bookingStatus));
      return;
    }
    if (!conversationId) return;
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Location access is required to share a place.');
      return;
    }
    setSending(true);
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const saved = await messagingApi.sendLocationMessage(conversationId, {
        lat: pos.coords.latitude,
        lng: pos.coords.longitude,
        label: 'Shared location',
      });
      setMessages((prev) => [...prev, saved]);
      applySentMessage(conversationId, saved);
      refresh();
      stickToLatest();
    } catch (e) {
      Alert.alert('Could not share location', e?.message || 'Try again.');
    } finally {
      setSending(false);
    }
  }, [
    mediaUnlocked,
    bookingStatus,
    conversationId,
    closeAttachMenu,
    applySentMessage,
    refresh,
    stickToLatest,
  ]);

  const sendPickupSpot = useCallback(async () => {
    closeAttachMenu();
    if (!conversationId) return;
    const snap = conversation?.bookingSnapshot || {};
    const lat = snap.latitude;
    const lng = snap.longitude;
    if (typeof lat !== 'number' || typeof lng !== 'number') {
      Alert.alert(
        'Pickup spot unavailable',
        'This listing does not have map coordinates yet. You can still share the address in a message.',
      );
      return;
    }
    setSending(true);
    try {
      const saved = await messagingApi.sendLocationMessage(conversationId, {
        lat,
        lng,
        label: 'Pickup spot',
        address: formatAddressLine(snap.pickupAddress) || undefined,
      });
      setMessages((prev) => [...prev, saved]);
      applySentMessage(conversationId, saved);
      refresh();
      stickToLatest();
    } catch (e) {
      Alert.alert('Could not send pickup spot', e?.message || 'Try again.');
    } finally {
      setSending(false);
    }
  }, [
    conversationId,
    conversation?.bookingSnapshot,
    closeAttachMenu,
    applySentMessage,
    refresh,
    stickToLatest,
  ]);

  const pickPhoto = useCallback(async () => {
    closeAttachMenu();
    if (!mediaUnlocked) {
      Alert.alert('Photos locked', chatMediaLockMessage(bookingStatus));
      return;
    }
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Photo library access is required to send a photo.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.8,
      allowsMultipleSelection: true,
      selectionLimit: 5,
    });
    if (result.canceled || !result.assets?.length) return;
    for (const asset of result.assets.slice(0, 5)) {
      // eslint-disable-next-line no-await-in-loop
      await uploadPhoto(asset);
    }
  }, [mediaUnlocked, bookingStatus, uploadPhoto, closeAttachMenu]);

  const takePhoto = useCallback(async () => {
    closeAttachMenu();
    if (!mediaUnlocked) {
      Alert.alert('Photos locked', chatMediaLockMessage(bookingStatus));
      return;
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Camera access is required to take a photo.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.8,
    });
    if (result.canceled || !result.assets?.[0]) return;
    await uploadPhoto(result.assets[0]);
  }, [mediaUnlocked, bookingStatus, uploadPhoto, closeAttachMenu]);

  const decorated = useMemo(() => withDaySeparators(messages), [messages]);

  const renderItem = useCallback(
    ({ item }) => {
      if (item.type === 'day-separator') {
        return (
          <View style={styles.daySeparator}>
            <View style={styles.dayLine} />
            <Text style={styles.dayLabel}>{item.label}</Text>
            <View style={styles.dayLine} />
          </View>
        );
      }
      if (item.type === 'system') {
        return (
          <View style={styles.systemRow}>
            <Text style={styles.systemText}>{systemLine(item, tripForThread, conversation, user?.id)}</Text>
          </View>
        );
      }
      const isMine = item.senderUserId === user?.id;
      const imageUrl = item.type === 'image' ? messageImageUrl(item) : null;
      const isLocation = item.type === 'location';
      const lat = item.metadata?.lat;
      const lng = item.metadata?.lng;
      const isLastMine =
        isMine && !item.pending && item.id === lastMineMessageId;
      const createdMs = Number(item.createdAt) || 0;
      const readMs = counterpartLastReadAt != null ? Number(counterpartLastReadAt) : null;
      const isRead = isLastMine && readMs != null && createdMs > 0 && createdMs <= readMs;
      // iMessage-style: only the latest outgoing message shows status.
      const receiptLabel = isLastMine ? (isRead ? 'Read' : 'Delivered') : null;

      return (
        <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
          <View
            style={[
              styles.bubble,
              isMine ? styles.bubbleMine : styles.bubbleTheirs,
              imageUrl ? styles.bubbleImageWrap : null,
              item.pending && styles.bubblePending,
            ]}
          >
            {imageUrl ? (
              <Image
                source={{ uri: imageUrl }}
                style={styles.bubbleImage}
                resizeMode="cover"
                onLoad={() => {
                  if (shouldStickToBottomRef.current) scrollToLatest(false);
                }}
              />
            ) : isLocation ? (
              <TouchableOpacity
                onPress={() => {
                  const url = `https://maps.apple.com/?ll=${lat},${lng}`;
                  Linking.openURL(url).catch(() => {});
                }}
                activeOpacity={0.85}
              >
                <Text style={isMine ? styles.bubbleTextMine : styles.bubbleTextTheirs}>
                  {item.text}
                </Text>
                <Text style={isMine ? styles.mapsLinkMine : styles.mapsLinkTheirs}>
                  Open in Maps
                </Text>
              </TouchableOpacity>
            ) : (
              <Text style={isMine ? styles.bubbleTextMine : styles.bubbleTextTheirs}>
                {item.text}
              </Text>
            )}
            <Text style={isMine ? styles.bubbleTimeMine : styles.bubbleTimeTheirs}>
              {item.pending ? 'sending…' : formatTime(item.createdAt)}
            </Text>
          </View>
          {receiptLabel ? <Text style={styles.readReceipt}>{receiptLabel}</Text> : null}
        </View>
      );
    },
    [user?.id, lastMineMessageId, counterpartLastReadAt, scrollToLatest, tripForThread, conversation],
  );

  const listing = conversation?.bookingSnapshot;
  const counterpartName = conversation?.counterpart?.fullName || paramCounterpartName;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={0}
    >
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={12}
        >
          <BackIcon />
        </TouchableOpacity>
        {conversation?.counterpart?.avatarUrl ? (
          <Image
            source={{ uri: resolveMediaUrl(conversation.counterpart.avatarUrl) }}
            style={styles.headerAvatar}
          />
        ) : (
          <View style={[styles.headerAvatar, styles.headerAvatarFallback]}>
            <Text style={styles.headerAvatarInitial}>
              {String(counterpartName || '?')
                .trim()
                .slice(0, 1)
                .toUpperCase()}
            </Text>
          </View>
        )}
        <View style={styles.headerBody}>
          <TouchableOpacity
            onPress={openCounterpartProfile}
            activeOpacity={0.85}
            disabled={!conversation?.counterpart?.id}
          >
            <Text style={styles.headerTitle} numberOfLines={1}>
              {counterpartName}
            </Text>
          </TouchableOpacity>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {(() => {
              const role = viewerRole === 'guest' ? 'Host' : 'Guest';
              const parts = [role];
              const rating = conversation?.counterpart?.rating;
              if (rating != null && Number(rating) > 0) {
                parts.push(`★ ${Number(rating).toFixed(1)}`);
              }
              const reply = conversation?.counterpart?.replyTimeLabel;
              if (viewerRole === 'guest' && reply) {
                parts.push(`replies in about ${reply}`);
              }
              return parts.join(' · ');
            })()}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => setOptionsOpen(true)}
          style={styles.moreBtn}
          hitSlop={12}
          accessibilityLabel="Chat options"
        >
          <Text style={[styles.moreBtnText, { color: colors.text }]}>···</Text>
        </TouchableOpacity>
      </View>

      {!loading && !error && listing ? (
        <TouchableOpacity
          style={[styles.tripCard, { backgroundColor: colors.tinted }]}
          onPress={openTripDetails}
          activeOpacity={0.85}
          accessibilityLabel="Open trip details"
        >
          {listing.listingCoverUri ? (
            <Image
              source={{ uri: resolveMediaUrl(listing.listingCoverUri) }}
              style={styles.tripThumb}
            />
          ) : null}
          <View style={styles.tripCardBody}>
            <Text style={[styles.tripCardTitle, { color: colors.text }]} numberOfLines={1}>
              {[listing.listingTitle, conversation?.dateRangeLabel].filter(Boolean).join(' · ')}
            </Text>
            {conversation?.statusPill ? (
              <Text style={[styles.tripCardPill, { color: colors.primary }]}>
                {conversation.statusPill}
              </Text>
            ) : null}
          </View>
          <Text style={[styles.tripCardLink, { color: colors.primary }]}>Trip ›</Text>
        </TouchableOpacity>
      ) : null}

      {loading ? (
        <View style={styles.loaderWrap}>
          <ActivityIndicator color={COLORS.GREENY_BLUE_TWO} />
        </View>
      ) : error ? (
        <View style={styles.loaderWrap}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={bootstrap} activeOpacity={0.8}>
            <Text style={styles.retryBtnText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={decorated}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          onEndReachedThreshold={0.05}
          onEndReached={loadOlder}
          onContentSizeChange={() => {
            if (shouldStickToBottomRef.current) {
              listRef.current?.scrollToEnd({ animated: false });
            }
          }}
          onLayout={() => {
            if (shouldStickToBottomRef.current) scrollToLatest(false);
          }}
          onScroll={(e) => {
            const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
            const distanceFromBottom =
              contentSize.height - layoutMeasurement.height - contentOffset.y;
            // Only unpin when the user scrolls up to read history.
            shouldStickToBottomRef.current = distanceFromBottom < 100;
          }}
          scrollEventThrottle={32}
          ListEmptyComponent={
            <View style={styles.emptyThread}>
              <Text style={styles.emptyThreadText}>
                No messages yet. Say hi to get the conversation started.
              </Text>
            </View>
          }
        />
      )}

      {attachMenuOpen ? (
        <Pressable style={styles.attachDismissHit} onPress={closeAttachMenu} />
      ) : null}

      <View style={styles.composerStack}>
        {attachMenuOpen ? (
          <View style={styles.attachMenuDock}>
            <AttachMenuBlur intensity={70} tint="light" style={styles.attachMenuBlur}>
              <View style={styles.attachMenuGlass}>
                <Text style={[styles.attachMenuTitle, { color: colors.text }]}>Send</Text>
                <TouchableOpacity
                  style={styles.attachMenuRow}
                  onPress={() => void takePhoto()}
                  activeOpacity={0.75}
                  accessibilityLabel="Take a photo"
                >
                  <CameraMenuIcon />
                  <View style={styles.attachMenuCopy}>
                    <Text style={styles.attachMenuLabel}>Take a photo</Text>
                    <Text style={[styles.attachMenuSub, { color: colors.textSecondary }]}>
                      Dents, fuel level, where you parked.
                    </Text>
                  </View>
                </TouchableOpacity>
                <View style={styles.attachMenuDivider} />
                <TouchableOpacity
                  style={styles.attachMenuRow}
                  onPress={() => void pickPhoto()}
                  activeOpacity={0.75}
                  accessibilityLabel="Choose photos"
                >
                  <PhotosMenuIcon />
                  <View style={styles.attachMenuCopy}>
                    <Text style={styles.attachMenuLabel}>Choose photos</Text>
                    <Text style={[styles.attachMenuSub, { color: colors.textSecondary }]}>
                      Up to 5 at a time.
                    </Text>
                  </View>
                </TouchableOpacity>
                <View style={styles.attachMenuDivider} />
                <TouchableOpacity
                  style={styles.attachMenuRow}
                  onPress={() =>
                    void (viewerRole === 'host' ? sendPickupSpot() : shareLocation())
                  }
                  activeOpacity={0.75}
                  accessibilityLabel={
                    viewerRole === 'host' ? 'Send pickup spot' : 'Share where I am'
                  }
                >
                  <PhotosMenuIcon />
                  <View style={styles.attachMenuCopy}>
                    <Text style={styles.attachMenuLabel}>
                      {viewerRole === 'host' ? 'Send pickup spot' : 'Share where I am'}
                    </Text>
                    <Text style={[styles.attachMenuSub, { color: colors.textSecondary }]}>
                      {viewerRole === 'host'
                        ? 'The listing pickup pin, in one tap.'
                        : 'So they can find you at pickup or return.'}
                    </Text>
                  </View>
                </TouchableOpacity>
                <TouchableOpacity onPress={closeAttachMenu} style={styles.attachCancel}>
                  <Text style={[styles.attachCancelText, { color: colors.text }]}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </AttachMenuBlur>
          </View>
        ) : null}

        {showOffPlatformTip ? (
          <View style={[styles.offPlatformTip, { backgroundColor: colors.warningTint }]}>
            <Text style={[styles.offPlatformText, { color: colors.text }]}>
              Keep payments on Rent Your Ride — paying outside the app isn't protected.
            </Text>
          </View>
        ) : null}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.quickRow}
          contentContainerStyle={styles.quickRowContent}
          keyboardShouldPersistTaps="handled"
        >
          {quickReplies.map((q) => (
            <TouchableOpacity
              key={q}
              style={[styles.quickChip, { backgroundColor: colors.fill }]}
              onPress={() => setDraft(q)}
            >
              <Text style={[styles.quickChipText, { color: colors.text }]}>{q}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
        <View style={[styles.composer, { paddingBottom: 8 + insets.bottom }]}>
          <TouchableOpacity
            style={styles.attachBtn}
            onPress={toggleAttachMenu}
            disabled={sending}
            activeOpacity={0.85}
            accessibilityLabel={attachMenuOpen ? 'Close attachment menu' : 'Open attachment menu'}
          >
            <AttachIcon locked={!mediaUnlocked} open={attachMenuOpen} />
          </TouchableOpacity>
          {viewerRole === 'host' && quickReplies.length > 0 ? (
            <TouchableOpacity
              style={styles.savedReplyBtn}
              onPress={insertSavedReply}
              accessibilityLabel="Saved replies"
              hitSlop={8}
            >
              <Text style={[styles.savedReplyBtnText, { color: colors.primary }]}>Reply</Text>
            </TouchableOpacity>
          ) : null}
          <TextInput
            style={styles.input}
            value={draft}
            onChangeText={setDraft}
            placeholder="Message…"
            placeholderTextColor="rgb(171,171,171)"
            multiline
            maxLength={2000}
            editable={!sending}
          />
          <TouchableOpacity
            style={[styles.sendBtn, (!draft.trim() || sending) && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!draft.trim() || sending}
            activeOpacity={0.85}
          >
            {sending && !draft.trim() ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <SendIcon disabled={!draft.trim()} />
            )}
          </TouchableOpacity>
        </View>
      </View>
      <ChatOptionsSheet
        visible={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        counterpartName={counterpartName}
        carLabel={conversation?.carLabel || listing?.listingTitle}
        dateRangeLabel={conversation?.dateRangeLabel}
        muted={!!conversation?.muted}
        archived={!!conversation?.archived}
        canBlock={['completed', 'cancelled', 'declined', 'no_show'].includes(bookingStatus)}
        onTripDetails={() => {
          setOptionsOpen(false);
          openTripDetails();
        }}
        onToggleMute={async () => {
          setOptionsOpen(false);
          if (!conversationId) return;
          try {
            const conv = await messagingApi.setConversationMuted(
              conversationId,
              !conversation?.muted,
            );
            setConversation(conv);
          } catch (e) {
            Alert.alert('Could not update', e?.message || 'Try again.');
          }
        }}
        onToggleArchive={async () => {
          setOptionsOpen(false);
          if (!conversationId) return;
          try {
            await messagingApi.setConversationArchived(conversationId, !conversation?.archived);
            navigation.goBack();
            refresh();
          } catch (e) {
            Alert.alert('Could not update', e?.message || 'Try again.');
          }
        }}
        onReport={() => {
          setOptionsOpen(false);
          Alert.prompt(
            'Report a problem',
            'Tell us what happened',
            async (text) => {
              if (!text?.trim() || !conversationId) return;
              try {
                await messagingApi.reportConversation(conversationId, text.trim());
                Alert.alert('Sent', 'Support will review your report.');
              } catch (e) {
                Alert.alert('Could not send', e?.message || 'Try again.');
              }
            },
          );
        }}
        onBlock={async () => {
          setOptionsOpen(false);
          if (!conversationId) return;
          Alert.alert('Block this person?', 'You will not be able to book each other again.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Block',
              style: 'destructive',
              onPress: async () => {
                try {
                  await messagingApi.blockConversationCounterpart(conversationId);
                  Alert.alert('Blocked');                  navigation.goBack();
                } catch (e) {
                  Alert.alert('Could not block', e?.message || 'Try again.');
                }
              },
            },
          ]);
        }}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12 * scale,
    paddingBottom: 12 * scale,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(0,0,0,0.08)',
  },
  backBtn: {
    padding: 6,
    marginRight: 4,
  },
  headerBody: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 16 * scale,
    color: 'rgb(14,38,43)',
  },
  headerSubtitle: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 12 * scale,
    color: COLORS.GREENY_BLUE_TWO,
    marginTop: 2,
  },
  headerAvatar: {
    width: 36 * scale,
    height: 36 * scale,
    borderRadius: 18 * scale,
    marginLeft: 8,
  },
  headerAvatarFallback: {
    backgroundColor: 'rgba(76,182,177,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerAvatarInitial: {
    fontFamily: FONTS.NUNITO_BOLD,
    fontSize: 14 * scale,
    color: COLORS.GREENY_BLUE_TWO,
  },
  moreBtn: { paddingHorizontal: 8, paddingVertical: 4 },
  moreBtnText: { fontSize: 22 * scale, fontFamily: fonts.heavy, letterSpacing: 2 },
  tripCard: {
    flexDirection: 'row',
    borderRadius: radius.card,
    padding: 10,
    marginHorizontal: 12 * scale,
    marginBottom: 8,
    alignItems: 'center',
  },
  tripThumb: { width: 56, height: 56, borderRadius: 12, marginRight: 10 },
  tripCardBody: { flex: 1 },
  tripCardTitle: { fontFamily: fonts.heavy, fontSize: 15 },
  tripCardDates: { fontFamily: fonts.regular, fontSize: 13, marginTop: 2 },
  tripCardPill: { fontFamily: fonts.heavy, fontSize: 12, marginTop: 4 },
  tripCardLink: { fontFamily: fonts.heavy, fontSize: 13, marginLeft: 8 },
  offPlatformTip: {
    marginHorizontal: 12 * scale,
    marginBottom: 6,
    padding: 10,
    borderRadius: radius.field,
  },
  offPlatformText: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  quickRow: { maxHeight: 40, marginBottom: 6 },
  quickRowContent: { paddingHorizontal: 12 * scale, gap: 8 },
  quickChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.button,
    marginRight: 8,
  },
  quickChipText: { fontFamily: fonts.heavy, fontSize: 13 },
  mapsLinkMine: {
    fontFamily: fonts.heavy,
    fontSize: 12,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 4,
    textDecorationLine: 'underline',
  },
  mapsLinkTheirs: {
    fontFamily: fonts.heavy,
    fontSize: 12,
    color: COLORS.GREENY_BLUE_TWO,
    marginTop: 4,
    textDecorationLine: 'underline',
  },
  loaderWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  errorText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: '#c14a4a',
    textAlign: 'center',
    marginBottom: 16,
  },
  retryBtn: {
    backgroundColor: COLORS.GREENY_BLUE_TWO,
    paddingHorizontal: 24,
    paddingVertical: 10,
    borderRadius: 20,
  },
  retryBtnText: {
    color: '#fff',
    fontFamily: FONTS.NUNITO_SEMIBOLD,
  },
  listContent: {
    paddingHorizontal: 12 * scale,
    paddingVertical: 16 * scale,
  },
  emptyThread: {
    padding: 40,
    alignItems: 'center',
  },
  emptyThreadText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: 'rgb(150,150,150)',
    textAlign: 'center',
  },
  daySeparator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 12 * scale,
  },
  dayLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(0,0,0,0.1)',
  },
  dayLabel: {
    marginHorizontal: 10,
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11 * scale,
    color: 'rgb(150,150,150)',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  systemRow: {
    alignSelf: 'center',
    backgroundColor: 'rgba(76,182,177,0.10)',
    paddingHorizontal: 14 * scale,
    paddingVertical: 8 * scale,
    borderRadius: 14 * scale,
    marginVertical: 8 * scale,
    maxWidth: '85%',
  },
  systemText: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 12 * scale,
    color: COLORS.GREENY_BLUE,
    textAlign: 'center',
  },
  bubbleRow: {
    marginVertical: 4 * scale,
  },
  bubbleRowMine: {
    alignItems: 'flex-end',
  },
  bubbleRowTheirs: {
    alignItems: 'flex-start',
  },
  bubble: {
    maxWidth: '78%',
    paddingHorizontal: 14 * scale,
    paddingVertical: 10 * scale,
    borderRadius: 18 * scale,
  },
  bubbleImageWrap: {
    paddingHorizontal: 4 * scale,
    paddingTop: 4 * scale,
    paddingBottom: 8 * scale,
    overflow: 'hidden',
  },
  bubbleMine: {
    backgroundColor: COLORS.GREENY_BLUE_TWO,
    borderBottomRightRadius: 4 * scale,
  },
  bubbleTheirs: {
    backgroundColor: '#f0f0f0',
    borderBottomLeftRadius: 4 * scale,
  },
  bubblePending: {
    opacity: 0.65,
  },
  bubbleImage: {
    width: MAX_BUBBLE_IMAGE,
    height: MAX_BUBBLE_IMAGE * 0.75,
    borderRadius: 14 * scale,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  bubbleTextMine: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15 * scale,
    color: '#fff',
    lineHeight: 20 * scale,
  },
  bubbleTextTheirs: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15 * scale,
    color: 'rgb(14,38,43)',
    lineHeight: 20 * scale,
  },
  bubbleTimeMine: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 10 * scale,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  bubbleTimeTheirs: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 10 * scale,
    color: 'rgba(0,0,0,0.45)',
    marginTop: 4,
    alignSelf: 'flex-end',
  },
  readReceipt: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11 * scale,
    color: 'rgba(14,38,43,0.45)',
    marginTop: 2,
    marginRight: 4,
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12 * scale,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.08)',
    backgroundColor: '#fff',
  },
  attachBtn: {
    width: 40 * scale,
    height: 40 * scale,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    marginBottom: 2,
  },
  savedReplyBtn: {
    paddingHorizontal: 8,
    paddingVertical: 8,
    marginRight: 4,
    marginBottom: 2,
  },
  savedReplyBtnText: { fontFamily: fonts.heavy, fontSize: 13 * scale },
  composerStack: {
    zIndex: 20,
    backgroundColor: '#fff',
  },
  // Covers the thread so tapping outside closes the menu; composerStack stays above.
  attachDismissHit: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 15,
  },
  // Sits in the column above the composer so KeyboardAvoidingView keeps it on-screen.
  attachMenuDock: {
    alignSelf: 'flex-start',
    marginLeft: 12 * scale,
    marginBottom: 6 * scale,
    minWidth: 200 * scale,
    borderRadius: 22 * scale,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 14,
  },
  attachMenuBlur: {
    borderRadius: 22 * scale,
    overflow: 'hidden',
  },
  attachMenuGlass: {
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.55)',
    paddingVertical: 6 * scale,
  },
  attachMenuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12 * scale,
    paddingHorizontal: 14 * scale,
  },
  attachMenuDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(14,38,43,0.12)',
    marginLeft: 58 * scale,
  },
  attachMenuTitle: {
    fontFamily: fonts.heavy,
    fontSize: 16 * scale,
    textAlign: 'center',
    paddingVertical: 8 * scale,
  },
  attachMenuCopy: { flex: 1, marginLeft: 12 * scale },
  attachMenuLabel: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 16 * scale,
    color: 'rgb(14,38,43)',
  },
  attachMenuSub: {
    fontFamily: fonts.regular,
    fontSize: 12 * scale,
    marginTop: 2,
    lineHeight: 16 * scale,
  },
  attachCancel: { alignItems: 'center', paddingVertical: 12 * scale },
  attachCancelText: { fontFamily: fonts.heavy, fontSize: 16 * scale },
  menuIconCircle: {
    width: 36 * scale,
    height: 36 * scale,
    borderRadius: 18 * scale,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconCamera: {
    backgroundColor: COLORS.GREENY_BLUE,
  },
  menuIconPhotos: {
    backgroundColor: COLORS.GREENY_BLUE_TWO,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 40 * scale,
    borderRadius: 20 * scale,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.1)',
    paddingHorizontal: 14 * scale,
    paddingTop: Platform.OS === 'ios' ? 10 : 6,
    paddingBottom: Platform.OS === 'ios' ? 10 : 6,
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 15 * scale,
    color: 'rgb(14,38,43)',
    backgroundColor: '#fafafa',
  },
  sendBtn: {
    marginLeft: 8,
    width: 44 * scale,
    height: 44 * scale,
    borderRadius: 22 * scale,
    backgroundColor: COLORS.GREENY_BLUE_TWO,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: {
    backgroundColor: 'rgba(76,182,177,0.5)',
  },
});

