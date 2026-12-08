import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  blockConversationCounterpart,
  getConversation,
  getHostMessagingSettings,
  listMessages,
  markConversationRead,
  reportConversation,
  sendLocationMessage,
  sendMessage,
  sendPhotoMessage,
  setConversationArchived,
  setConversationMuted,
  type ChatMessage,
  type Conversation,
  type SavedReply,
} from '../../api/messaging';
import { getListing, listingPhotoUrl } from '../../api/listings';
import { useAuth } from '../../auth/AuthContext';
import { useMessagingUnread } from '../../auth/MessagingUnreadContext';
import { Lightbox, mediaSrc } from '../../components/trips/TripUi';
import {
  Avatar,
  BackIcon,
  Button,
  CameraIcon,
  Chip,
  Dialog,
  LocateIcon,
  PlusIcon,
  Radio,
  StarIcon,
  TextField,
  useToast,
} from '../../components/ui';
import { trackEvent } from '../../utils/analytics';
import {
  chatMediaLockMessage,
  isChatMediaUnlocked,
} from '../../utils/chatCapabilities';
import { systemLine } from '../../utils/chatSystemLine';
import { isOffPlatformText } from '../../utils/offPlatform';
import {
  canBlockCounterpart,
  guestQuickReplies,
  hostQuickReplies,
  resizeChatPhoto,
  showQuickReplies,
} from '../../utils/messagesInbox';
import {
  firstName,
  formatBubbleTime,
  formatReportMessage,
  locationMeta,
  mapsUrl,
  messageImageUrl,
  pillTone,
  REPORT_REASONS,
  staticMapUrl,
  THREAD_POLL_MS,
  tripCardStatusLine,
  withDaySeparators,
  type ReportReason,
} from './helpers';

type Optimistic = ChatMessage & { pending?: boolean; failed?: boolean; localId?: string };

type Props = {
  conversationId: string;
  onConversationUpdated?: (c: Conversation) => void;
  showBack?: boolean;
  backTo?: string;
};

const HELP_OFF_PLATFORM = '/contact';

export default function ThreadView({
  conversationId,
  onConversationUpdated,
  showBack,
  backTo = '/messages',
}: Props) {
  const { user } = useAuth();
  const { refreshUnread } = useMessagingUnread();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const highlightId = searchParams.get('m');

  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [coverFallback, setCoverFallback] = useState<string | null>(null);
  const [messages, setMessages] = useState<Optimistic[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [blockedLocal, setBlockedLocal] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [attachOpen, setAttachOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason | null>(null);
  const [reportNote, setReportNote] = useState('');
  const [reporting, setReporting] = useState(false);
  const [savedReplies, setSavedReplies] = useState<SavedReply[]>([]);
  const [lightbox, setLightbox] = useState<{ urls: string[]; index: number } | null>(null);
  const [liveAnnounce, setLiveAnnounce] = useState('');
  const [usedQuick, setUsedQuick] = useState(false);
  const [usedSaved, setUsedSaved] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const photoRef = useRef<HTMLInputElement | null>(null);
  const cameraRef = useRef<HTMLInputElement | null>(null);
  const stickBottom = useRef(true);
  const openedTracked = useRef<string | null>(null);

  const fillComposer = (text: string, source: 'quick' | 'saved') => {
    setDraft(text);
    setUsedQuick(source === 'quick');
    setUsedSaved(source === 'saved');
    // Keep the page from jumping when the box is focused after a chip tap.
    requestAnimationFrame(() => composerRef.current?.focus({ preventScroll: true }));
  };

  const currentUserId = user?.id;
  const status = conversation?.bookingSnapshot?.status;
  const mediaUnlocked =
    conversation?.mediaUnlocked === true || isChatMediaUnlocked(status);
  const name = conversation?.counterpart.fullName || 'them';
  const shortName = firstName(name);
  const canBlock = canBlockCounterpart(status);
  const offPlatformDraft = isOffPlatformText(draft);

  const threadItems = useMemo(() => withDaySeparators(messages), [messages]);

  const lastMineId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.type === 'system' || m.pending || m.failed) continue;
      if (m.senderUserId === currentUserId) return m.id;
    }
    return null;
  }, [messages, currentUserId]);

  const quickReplies = useMemo(() => {
    if (!showQuickReplies(status) || !status) return [];
    return conversation?.role === 'host'
      ? hostQuickReplies(status)
      : guestQuickReplies(status);
  }, [status, conversation?.role]);

  const photoUrls = useMemo(
    () =>
      messages
        .map(messageImageUrl)
        .filter((u): u is string => !!u)
        .map((u) => mediaSrc(u)),
    [messages],
  );

  const markRead = useCallback(async () => {
    try {
      await markConversationRead(conversationId);
      void refreshUnread();
      setConversation((prev) => (prev ? { ...prev, unreadCount: 0 } : prev));
      onConversationUpdated?.({
        ...(conversation as Conversation),
        id: conversationId,
        unreadCount: 0,
      } as Conversation);
    } catch {
      /* ignore */
    }
  }, [conversationId, refreshUnread, onConversationUpdated, conversation]);

  const loadLatest = useCallback(
    async (opts?: { quiet?: boolean }) => {
      const [page, conv] = await Promise.all([
        listMessages(conversationId, { take: 40 }),
        getConversation(conversationId),
      ]);
      setConversation(conv);
      onConversationUpdated?.(conv);
      setHasMore(page.hasMore);
      setMessages((prev) => {
        const pending = prev.filter((m) => m.pending || m.failed);
        const remote = page.messages || [];
        if (!pending.length) return remote;
        const remoteIds = new Set(remote.map((m) => m.id));
        return [...remote, ...pending.filter((p) => !p.id || !remoteIds.has(p.id))];
      });
      if (!opts?.quiet) await markRead();
      return conv;
    },
    [conversationId, markRead, onConversationUpdated],
  );

  useEffect(() => {
    let cancelled = false;
    setDraft('');
    setBlockedLocal(false);
    setMessages([]);
    setConversation(null);
    setCoverFallback(null);
    stickBottom.current = true;
    void (async () => {
      try {
        const conv = await loadLatest();
        if (cancelled || !conv) return;
        if (openedTracked.current !== conversationId) {
          openedTracked.current = conversationId;
          trackEvent('conversation_opened', { conversation_id: conversationId });
        }
      } catch {
        if (!cancelled) toast.show('Could not load conversation', 'error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const snap = conversation?.bookingSnapshot;
    if (!snap || snap.listingCoverUri) {
      setCoverFallback(null);
      return;
    }
    const listingId = snap.listingId;
    if (!listingId) {
      setCoverFallback(null);
      return;
    }
    let cancelled = false;
    void getListing(listingId)
      .then((listing) => {
        if (cancelled) return;
        setCoverFallback(listingPhotoUrl(listing));
      })
      .catch(() => {
        if (!cancelled) setCoverFallback(null);
      });
    return () => {
      cancelled = true;
    };
  }, [conversation?.bookingSnapshot?.listingCoverUri, conversation?.bookingSnapshot?.listingId]);

  useEffect(() => {
    if (conversation?.role !== 'host') {
      setSavedReplies([]);
      return;
    }
    let cancelled = false;
    void getHostMessagingSettings()
      .then((s) => {
        if (!cancelled) setSavedReplies(s.savedReplies || []);
      })
      .catch(() => {
        if (!cancelled) setSavedReplies([]);
      });
    return () => {
      cancelled = true;
    };
  }, [conversation?.role]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !stickBottom.current) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, conversationId]);

  useEffect(() => {
    if (!highlightId) return;
    const t = window.setTimeout(() => {
      const node = document.getElementById(`msg-${highlightId}`);
      const scroller = scrollRef.current;
      if (node && scroller) {
        stickBottom.current = false;
        const top =
          node.offsetTop - scroller.clientHeight / 2 + node.clientHeight / 2;
        scroller.scrollTop = Math.max(0, top);
        node.classList.add('is-highlight');
        window.setTimeout(() => node.classList.remove('is-highlight'), 1800);
      }
      const next = new URLSearchParams(searchParams);
      next.delete('m');
      setSearchParams(next, { replace: true });
    }, 120);
    return () => window.clearTimeout(t);
  }, [highlightId, messages.length]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!conversationId) return;
    const tick = () => {
      if (document.visibilityState !== 'visible') return;
      void (async () => {
        try {
          const prevLen = messages.length;
          await loadLatest({ quiet: true });
          if (document.visibilityState === 'visible') await markRead();
          setMessages((curr) => {
            if (curr.length > prevLen) {
              const newest = curr[curr.length - 1];
              if (newest && newest.senderUserId !== currentUserId) {
                setLiveAnnounce(`New message from ${shortName}`);
              }
            }
            return curr;
          });
        } catch {
          /* ignore */
        }
      })();
    };
    const id = window.setInterval(tick, THREAD_POLL_MS);
    const onVis = () => {
      if (document.visibilityState === 'visible') tick();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [conversationId, loadLatest, markRead, currentUserId, shortName, messages.length]);

  const loadEarlier = async () => {
    if (!messages.length || loadingEarlier || !hasMore) return;
    const el = scrollRef.current;
    const prevHeight = el?.scrollHeight || 0;
    setLoadingEarlier(true);
    stickBottom.current = false;
    try {
      const oldest = messages.find((m) => !m.pending && !m.failed);
      if (!oldest) return;
      const page = await listMessages(conversationId, {
        before: oldest.createdAt,
        take: 40,
      });
      setHasMore(page.hasMore);
      setMessages((prev) => {
        const ids = new Set(prev.map((m) => m.id));
        const older = (page.messages || []).filter((m) => !ids.has(m.id));
        return [...older, ...prev];
      });
      requestAnimationFrame(() => {
        if (el) el.scrollTop = el.scrollHeight - prevHeight;
      });
    } catch {
      toast.show('Could not load earlier messages', 'error');
    } finally {
      setLoadingEarlier(false);
    }
  };

  const applyOptimistic = (local: Optimistic) => {
    stickBottom.current = true;
    setMessages((prev) => [...prev, local]);
  };

  const sendText = async (text: string, meta?: { quick?: boolean; saved?: boolean }) => {
    const trimmed = text.trim();
    if (!trimmed || sending || blockedLocal) return;
    const localId = `local-${Date.now()}`;
    const optimistic: Optimistic = {
      id: localId,
      localId,
      conversationId,
      senderUserId: currentUserId || null,
      type: 'text',
      text: trimmed,
      metadata: null,
      createdAt: Date.now(),
      pending: true,
    };
    applyOptimistic(optimistic);
    setDraft('');
    setSending(true);
    setUsedQuick(false);
    setUsedSaved(false);
    try {
      const sent = await sendMessage(conversationId, trimmed);
      setMessages((prev) =>
        prev.map((m) => (m.localId === localId ? { ...sent } : m)),
      );
      trackEvent('message_sent', {
        type: 'text',
        quick_reply: !!meta?.quick,
        saved_reply: !!meta?.saved,
      });
      await markRead();
      const conv = await getConversation(conversationId);
      setConversation(conv);
      onConversationUpdated?.(conv);
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.localId === localId ? { ...m, pending: false, failed: true } : m,
        ),
      );
    } finally {
      setSending(false);
    }
  };

  const retryFailed = async (msg: Optimistic) => {
    if (!msg.failed || msg.type !== 'text') return;
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    await sendText(msg.text);
  };

  const onComposerKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const phone = window.matchMedia('(max-width: 767px)').matches;
    if (e.key === 'Enter' && !e.shiftKey && !phone) {
      e.preventDefault();
      void sendText(draft, { quick: usedQuick, saved: usedSaved });
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendText(draft, { quick: usedQuick, saved: usedSaved });
  };

  const sendPhotos = async (files: FileList | null) => {
    if (!files?.length || !mediaUnlocked) return;
    const list = Array.from(files).slice(0, 5);
    setAttachOpen(false);
    for (const file of list) {
      const localId = `local-photo-${Date.now()}-${Math.random()}`;
      const previewUrl = URL.createObjectURL(file);
      applyOptimistic({
        id: localId,
        localId,
        conversationId,
        senderUserId: currentUserId || null,
        type: 'image',
        text: '',
        metadata: { imageUrl: previewUrl },
        createdAt: Date.now(),
        pending: true,
      });
      try {
        const blob = await resizeChatPhoto(file);
        const sent = await sendPhotoMessage(conversationId, blob);
        setMessages((prev) =>
          prev.map((m) => (m.localId === localId ? sent : m)),
        );
        trackEvent('message_sent', {
          type: 'photo',
          quick_reply: false,
          saved_reply: false,
        });
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.localId === localId ? { ...m, pending: false, failed: true } : m,
          ),
        );
        toast.show('Could not send photo', 'error');
      } finally {
        URL.revokeObjectURL(previewUrl);
      }
    }
    if (photoRef.current) photoRef.current.value = '';
    if (cameraRef.current) cameraRef.current.value = '';
  };

  const shareLocation = () => {
    setAttachOpen(false);
    setLocError(null);
    if (!mediaUnlocked) return;
    if (!navigator.geolocation) {
      setLocError('Location isn’t available in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void (async () => {
          try {
            const sent = await sendLocationMessage(conversationId, {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              label: 'Shared location',
            });
            stickBottom.current = true;
            setMessages((prev) => [...prev, sent]);
            trackEvent('message_sent', {
              type: 'location',
              quick_reply: false,
              saved_reply: false,
            });
          } catch {
            toast.show('Could not share location', 'error');
          }
        })();
      },
      () => setLocError('Location permission denied.'),
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const tripHref = conversation?.bookingId
    ? `/profile/trips/${encodeURIComponent(conversation.bookingId)}`
    : null;

  const replyMinutes = conversation?.counterpart.replyMinutes;
  const rating = conversation?.counterpart.rating;
  const roleLabel = conversation?.role === 'guest' ? 'Host' : 'Guest';

  const tripNext = tripCardStatusLine(conversation);
  const coverUri =
    conversation?.bookingSnapshot?.listingCoverUri || coverFallback || null;

  return (
    <div className="msg-thread">
      <header className="msg-thread__header">
        {showBack ? (
          <Link to={backTo} className="msg-icon-btn" aria-label="Back to messages">
            <BackIcon size={18} />
          </Link>
        ) : null}
        {conversation?.counterpart.id ? (
          <Link
            to={`/u/${encodeURIComponent(conversation.counterpart.id)}`}
            className="msg-thread__avatar-link"
            aria-label={`${name}’s profile`}
          >
            <Avatar
              url={conversation.counterpart.avatarUrl}
              name={name}
              firstName={conversation.counterpart.firstName}
              lastName={conversation.counterpart.lastName}
              size={44}
            />
          </Link>
        ) : (
          <Avatar
            url={conversation?.counterpart.avatarUrl}
            name={name}
            firstName={conversation?.counterpart.firstName}
            lastName={conversation?.counterpart.lastName}
            size={44}
          />
        )}
        <div className="msg-thread__who">
          {conversation?.counterpart.id ? (
            <Link to={`/u/${encodeURIComponent(conversation.counterpart.id)}`} className="msg-thread__name">
              {name}
            </Link>
          ) : (
            <p className="msg-thread__name">{name}</p>
          )}
          <p className="msg-thread__sub">
            {roleLabel}
            {rating != null ? (
              <>
                {' '}
                · <StarIcon size={12} /> {Number(rating).toFixed(1)}
              </>
            ) : null}
            {replyMinutes != null ? ` · replies in about ${replyMinutes} min` : null}
          </p>
        </div>
        {tripHref ? (
          <Button variant="secondary" size="sm" href={tripHref}>
            Trip
          </Button>
        ) : null}
        <button
          type="button"
          className="msg-icon-btn"
          aria-label="Conversation options"
          onClick={() => setOptionsOpen(true)}
        >
          ⋯
        </button>
      </header>

      {conversation?.bookingSnapshot ? (
        tripHref ? (
          <Link to={tripHref} className="msg-trip-card">
            {coverUri ? (
              <img src={mediaSrc(coverUri)} alt="" />
            ) : (
              <span className="msg-trip-card__ph" aria-hidden />
            )}
            <span>
              <b>
                {conversation.carLabel || conversation.bookingSnapshot.listingTitle}
                {conversation.dateRangeLabel ? ` · ${conversation.dateRangeLabel}` : ''}
              </b>
              <span className="msg-trip-card__sub">
                {conversation.statusPill ? (
                  <span className={`msg-pill msg-pill--${pillTone(conversation.statusPill)}`}>
                    {conversation.statusPill}
                  </span>
                ) : null}
                {tripNext ? <> {tripNext}</> : null}
              </span>
            </span>
          </Link>
        ) : (
          <div className="msg-trip-card">
            <span>
              <b>{conversation.carLabel || conversation.bookingSnapshot.listingTitle}</b>
            </span>
          </div>
        )
      ) : null}

      <div
        className="msg-thread__scroll"
        ref={scrollRef}
        onScroll={() => {
          const el = scrollRef.current;
          if (!el) return;
          stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
      >
        <div className="ui-sr-only" aria-live="polite">
          {liveAnnounce}
        </div>
        {hasMore ? (
          <button type="button" className="msg-thread__earlier" onClick={() => void loadEarlier()}>
            {loadingEarlier ? 'Loading…' : 'Load earlier messages'}
          </button>
        ) : null}

        {threadItems.map((item) => {
          if (item.kind === 'day') {
            return (
              <div key={item.id} className="msg-day">
                {item.label}
              </div>
            );
          }
          const msg = item.message;
          if (msg.type === 'system') {
            const line = systemLine(
              msg,
              conversation?.bookingSnapshot
                ? { bookingDates: conversation.bookingSnapshot.bookingDates || undefined }
                : null,
              {
                role: conversation?.role,
                guestUserId: conversation?.bookingSnapshot?.guestUserId,
                counterpart: conversation?.counterpart,
              },
              currentUserId,
            );
            return (
              <div key={msg.id} className="msg-system">
                {line}
              </div>
            );
          }
          const mine = msg.senderUserId === currentUserId;
          const imageUrl = messageImageUrl(msg);
          const loc = locationMeta(msg);
          const showRead =
            mine &&
            !msg.pending &&
            !msg.failed &&
            msg.id === lastMineId &&
            conversation?.counterpartLastReadAt != null &&
            msg.createdAt <= (conversation.counterpartLastReadAt || 0);

          return (
            <article
              key={msg.id}
              id={`msg-${msg.id}`}
              className={`msg-bubble-row${mine ? ' is-mine' : ''}${msg.pending ? ' is-pending' : ''}${msg.failed ? ' is-failed' : ''}`}
            >
              {imageUrl ? (
                <button
                  type="button"
                  className="msg-bubble msg-bubble--photo"
                  onClick={() => {
                    const idx = photoUrls.indexOf(mediaSrc(imageUrl));
                    setLightbox({ urls: photoUrls, index: Math.max(0, idx) });
                  }}
                >
                  <img src={mediaSrc(imageUrl)} alt="Shared photo" />
                </button>
              ) : loc ? (
                <div className={`msg-bubble msg-bubble--loc${mine ? ' is-mine' : ''}`}>
                  <div className="msg-loc__map" aria-hidden>
                    {staticMapUrl(loc.lat, loc.lng) ? (
                      <img
                        className="msg-loc__static"
                        src={staticMapUrl(loc.lat, loc.lng) || undefined}
                        alt=""
                        onError={(e) => {
                          const img = e.currentTarget;
                          img.style.display = 'none';
                          // Always show the pin art when Static Maps fails (403 / network).
                          img.parentElement?.classList.add('has-pin-fallback');
                        }}
                      />
                    ) : null}
                    <span className="msg-loc__pin-fallback" aria-hidden>
                      <LocateIcon size={28} />
                    </span>
                  </div>
                  <div className="msg-loc__body">
                    <b>{loc.label}</b>
                    {loc.address ? <span>{loc.address}</span> : null}
                    <a
                      className="msg-loc__maps"
                      href={mapsUrl(loc.lat, loc.lng)}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Open in Maps
                    </a>
                  </div>
                </div>
              ) : (
                <div className={`msg-bubble${mine ? ' is-mine' : ''}`}>
                  <p>{msg.text}</p>
                </div>
              )}
              <div className="msg-bubble__meta">
                {msg.failed ? (
                  <button type="button" className="msg-retry" onClick={() => void retryFailed(msg)}>
                    Not sent · Retry
                  </button>
                ) : (
                  <>
                    {formatBubbleTime(msg.createdAt)}
                    {showRead ? ' · Read' : null}
                    {msg.pending ? ' · Sending…' : null}
                  </>
                )}
              </div>
              {msg.offPlatform || (msg.type === 'text' && isOffPlatformText(msg.text)) ? (
                <p className="msg-off-platform msg-off-platform--received">
                  Keep payments in Rent Your Ride.{' '}
                  <a href={HELP_OFF_PLATFORM}>Why we ask</a>
                </p>
              ) : null}
            </article>
          );
        })}
      </div>

      {blockedLocal ? (
        <div className="msg-composer-banner">
          You blocked {shortName}. Messaging is closed.
        </div>
      ) : (
        <div className="msg-composer-wrap">
          {offPlatformDraft ? (
            <p className="msg-off-platform">
              Keep payments in Rent Your Ride. Trips paid outside the app or website aren’t covered,
              and we can’t help if something goes wrong.{' '}
              <a href={HELP_OFF_PLATFORM}>Why we ask</a>
            </p>
          ) : null}
          {locError ? <p className="msg-composer-error">{locError}</p> : null}

          {quickReplies.length || (conversation?.role === 'host' && savedReplies.length) ? (
            <div className="msg-reply-chips">
              {quickReplies.length ? (
                <div className="msg-quick" role="group" aria-label="Quick replies">
                  {quickReplies.map((r) => (
                    <Chip key={r} onClick={() => fillComposer(r, 'quick')}>
                      {r}
                    </Chip>
                  ))}
                </div>
              ) : null}

              {conversation?.role === 'host' && savedReplies.length ? (
                <div className="msg-saved" role="group" aria-label="Saved replies">
                  {savedReplies.slice(0, 8).map((r) => (
                    <Chip key={r.id} onClick={() => fillComposer(r.text, 'saved')}>
                      {r.title}
                    </Chip>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <form className="msg-composer" onSubmit={onSubmit}>
            <button
              type="button"
              className={`msg-icon-btn msg-attach${mediaUnlocked ? '' : ' is-locked'}`}
              aria-label="Add a photo or location"
              title={
                mediaUnlocked
                  ? 'Add a photo or location'
                  : chatMediaLockMessage(status)
              }
              disabled={!mediaUnlocked}
              onClick={() => {
                if (!mediaUnlocked) {
                  toast.show(chatMediaLockMessage(status), 'error');
                  return;
                }
                setAttachOpen(true);
              }}
            >
              <PlusIcon size={20} />
            </button>
            <textarea
              ref={composerRef}
              className="msg-composer__input"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onComposerKey}
              onFocus={(e) => {
                // Chromium scrolls the document to focused fields; keep Messages still.
                const y = window.scrollY;
                requestAnimationFrame(() => {
                  if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
                });
                void e;
              }}
              placeholder={`Message ${shortName}`}
              rows={1}
              maxLength={2000}
              aria-label={`Message ${shortName}`}
            />
            <button
              type="submit"
              className="msg-send"
              disabled={!draft.trim() || sending}
              aria-label="Send"
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                <path d="M4 12l16-8-6 16-2.5-6.5z" />
              </svg>
            </button>
          </form>
          {!mediaUnlocked ? (
            <p className="msg-media-lock">{chatMediaLockMessage(status)}</p>
          ) : null}
        </div>
      )}

      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        multiple
        className="msg-hidden-file"
        onChange={(e) => void sendPhotos(e.target.files)}
      />
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="msg-hidden-file"
        onChange={(e) => void sendPhotos(e.target.files)}
      />

      <Dialog
        open={optionsOpen}
        onClose={() => setOptionsOpen(false)}
        title="Conversation options"
        showTitle={false}
      >
        <div className="msg-sheet">
          <p className="msg-sheet__title">{name}</p>
          {tripHref ? (
            <button
              type="button"
              className="msg-sheet__row"
              onClick={() => {
                setOptionsOpen(false);
                navigate(tripHref);
              }}
            >
              Trip details
            </button>
          ) : null}
          <button
            type="button"
            className="msg-sheet__row"
            onClick={() => {
              void (async () => {
                try {
                  const next = !conversation?.muted;
                  const conv = await setConversationMuted(conversationId, next);
                  setConversation(conv);
                  onConversationUpdated?.(conv);
                  trackEvent('conversation_muted', { muted: next });
                  setOptionsOpen(false);
                  toast.show(next ? 'Muted' : 'Unmuted');
                } catch {
                  toast.show('Could not update mute', 'error');
                }
              })();
            }}
          >
            <span>{conversation?.muted ? 'Unmute' : 'Mute'}</span>
            <span className="msg-sheet__sub">No alerts until you turn them back on.</span>
          </button>
          <button
            type="button"
            className="msg-sheet__row"
            onClick={() => {
              void (async () => {
                try {
                  const next = !conversation?.archived;
                  const conv = await setConversationArchived(conversationId, next);
                  setConversation(conv);
                  onConversationUpdated?.(conv);
                  trackEvent('conversation_archived', { archived: next });
                  setOptionsOpen(false);
                  toast.show(next ? 'Archived' : 'Moved to inbox');
                  if (next) navigate('/messages');
                } catch {
                  toast.show('Could not update archive', 'error');
                }
              })();
            }}
          >
            <span>{conversation?.archived ? 'Unarchive' : 'Archive'}</span>
            <span className="msg-sheet__sub">
              Moves it out of your list. New messages bring it back.
            </span>
          </button>
          <button
            type="button"
            className="msg-sheet__row is-danger"
            onClick={() => {
              setOptionsOpen(false);
              setReportOpen(true);
            }}
          >
            Report a problem
          </button>
          <button
            type="button"
            className={`msg-sheet__row is-danger${canBlock ? '' : ' is-disabled'}`}
            disabled={!canBlock}
            onClick={() => {
              if (!canBlock) return;
              setOptionsOpen(false);
              setBlockOpen(true);
            }}
          >
            <span>Block {shortName}</span>
            <span className="msg-sheet__sub">
              {canBlock
                ? "You won't be able to book each other again."
                : 'Only after your trip ends'}
            </span>
          </button>
          <p className="msg-sheet__privacy">
            {shortName} isn’t told if you mute or archive.
          </p>
        </div>
      </Dialog>

      <Dialog open={attachOpen} onClose={() => setAttachOpen(false)} title="Add" showTitle={false}>
        <div className="msg-sheet">
          <p className="msg-sheet__title">Add a photo or share a location</p>
          <button
            type="button"
            className="msg-sheet__row msg-sheet__row--phone"
            onClick={() => cameraRef.current?.click()}
          >
            <CameraIcon size={20} />
            <span>
              Take a photo
              <span className="msg-sheet__sub">Dents, fuel level, where you parked</span>
            </span>
          </button>
          <button
            type="button"
            className="msg-sheet__row"
            onClick={() => photoRef.current?.click()}
          >
            Choose photos
            <span className="msg-sheet__sub">Up to 5 at a time</span>
          </button>
          <button type="button" className="msg-sheet__row" onClick={shareLocation}>
            <LocateIcon size={20} />
            <span>
              Share where I am
              <span className="msg-sheet__sub">So {shortName} can find you at pickup or return</span>
            </span>
          </button>
          <p className="msg-sheet__privacy">
            Your browser asks before sharing your location.
          </p>
        </div>
      </Dialog>

      <Dialog open={reportOpen} onClose={() => setReportOpen(false)} title="Report a problem">
        <div className="msg-report">
          {REPORT_REASONS.map((r) => (
            <Radio
              key={r}
              name="report-reason"
              value={r}
              checked={reportReason === r}
              onChange={(v) => setReportReason(v as ReportReason)}
              title={r}
            />
          ))}
          <TextField
            label="Note (optional)"
            multiline
            rows={3}
            value={reportNote}
            onChange={(e) => setReportNote(e.target.value)}
          />
          <p className="msg-report__privacy">
            Only Rent Your Ride sees this. {shortName} isn’t told who reported it.
          </p>
          <Button
            disabled={!reportReason || reporting}
            onClick={() => {
              if (!reportReason) return;
              const body = formatReportMessage(reportReason, reportNote);
              if (body.trim().length < 10) {
                toast.show('Add a bit more detail (at least 10 characters).', 'error');
                return;
              }
              setReporting(true);
              void (async () => {
                try {
                  await reportConversation(conversationId, body);
                  trackEvent('conversation_reported');
                  setReportOpen(false);
                  setReportReason(null);
                  setReportNote('');
                  toast.show('Report sent');
                } catch (err) {
                  toast.show(
                    err instanceof Error ? err.message : 'Could not send report',
                    'error',
                  );
                } finally {
                  setReporting(false);
                }
              })();
            }}
          >
            Send report
          </Button>
        </div>
      </Dialog>

      <Dialog open={blockOpen} onClose={() => setBlockOpen(false)} title={`Block ${shortName}?`}>
        <p className="msg-report__privacy">
          You won’t be able to book each other again.
        </p>
        <div className="msg-report__actions">
          <Button variant="secondary" onClick={() => setBlockOpen(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => {
              void (async () => {
                try {
                  await blockConversationCounterpart(conversationId);
                  trackEvent('user_blocked');
                  setBlockedLocal(true);
                  setBlockOpen(false);
                  toast.show('Blocked');
                } catch (err) {
                  toast.show(
                    err instanceof Error ? err.message : 'Could not block',
                    'error',
                  );
                }
              })();
            }}
          >
            Block
          </Button>
        </div>
      </Dialog>

      {lightbox ? (
        <Lightbox
          title="Photos"
          photos={lightbox.urls}
          index={lightbox.index}
          onIndex={(i) => (i == null ? setLightbox(null) : setLightbox({ ...lightbox, index: i }))}
        />
      ) : null}
    </div>
  );
}
