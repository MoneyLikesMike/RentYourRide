import { apiFetch } from './http';

export type InboxFilter = 'all' | 'unread' | 'hosting' | 'my_trips';
export type SearchType = 'everything' | 'photos' | 'places';
export type StatusPill = 'Request' | 'Your trip' | 'Booked' | 'Done' | 'Cancelled' | 'Expired';

export type ConversationLastMessage = {
  id?: string;
  text: string;
  createdAt: number;
  senderUserId: string | null;
  type: 'text' | 'system' | 'image' | 'location' | string;
  metadata?: Record<string, unknown> | null;
};

export type Conversation = {
  id: string;
  bookingId: string | null;
  role: 'guest' | 'host';
  counterpart: {
    id: string;
    firstName: string;
    lastName: string;
    fullName: string;
    avatarUrl: string | null;
    rating?: number | null;
    replyMinutes?: number | null;
  };
  bookingSnapshot: {
    id: string;
    status: string;
    listingId?: string;
    listingTitle: string;
    listingCoverUri: string | null;
    guestUserId: string;
    hostUserId: string;
    replyDeadline?: number | null;
    latitude?: number | null;
    longitude?: number | null;
    pickupAddress?: string | null;
    bookingDates?: { start?: number; end?: number; timeZone?: string } | null;
  } | null;
  lastMessage: ConversationLastMessage | null;
  unreadCount: number;
  counterpartLastReadAt?: number | null;
  mediaUnlocked?: boolean;
  muted?: boolean;
  archived?: boolean;
  statusPill?: StatusPill | string | null;
  carLabel?: string | null;
  dateRangeLabel?: string | null;
  replyDeadlineMs?: number | null;
  createdAt: number;
  updatedAt: number;
};

export type ChatMessage = {
  id: string;
  conversationId: string;
  senderUserId: string | null;
  type: 'text' | 'system' | 'image' | 'location' | string;
  text: string;
  metadata: Record<string, unknown> | null;
  createdAt: number;
  offPlatform?: boolean;
};

/** Flat row the search UI renders. API returns a nested hit; we normalize. */
export type MessageSearchHit = {
  conversationId: string;
  messageId: string;
  createdAt: number;
  type: string;
  text: string;
  highlight?: string;
  archived?: boolean;
  counterpartName?: string;
  carLabel?: string;
  dateRangeLabel?: string;
  imageUrl?: string | null;
  placeLabel?: string | null;
};

/** Nest `GET /v1/messaging/search` payload (same shape the app uses). */
type ApiMessageSearchHit = {
  conversationId: string;
  bookingId?: string | null;
  counterpart?: { fullName?: string; firstName?: string; lastName?: string };
  message?: {
    id?: string;
    type?: string;
    text?: string;
    createdAt?: number;
    metadata?: Record<string, unknown> | null;
  };
  highlight?: string;
  // Flat fields if a future API version already returns them
  messageId?: string;
  createdAt?: number;
  type?: string;
  text?: string;
  counterpartName?: string;
  carLabel?: string;
  dateRangeLabel?: string;
  imageUrl?: string | null;
  placeLabel?: string | null;
  archived?: boolean;
};

function normalizeSearchHit(raw: ApiMessageSearchHit): MessageSearchHit | null {
  const message = raw.message;
  const messageId = raw.messageId || message?.id;
  const conversationId = raw.conversationId;
  if (!conversationId || !messageId) return null;
  const meta = message?.metadata || null;
  let imageUrl: string | null = raw.imageUrl ?? null;
  let placeLabel: string | null = raw.placeLabel ?? null;
  const type = raw.type || message?.type || 'text';
  if (!imageUrl && type === 'image' && meta) {
    for (const key of ['imageUrl', 'url', 'uri', 'photoUrl']) {
      const v = meta[key];
      if (typeof v === 'string' && v) {
        imageUrl = v;
        break;
      }
    }
  }
  if (!placeLabel && type === 'location') {
    const label = meta && typeof meta.label === 'string' ? meta.label : null;
    const address = meta && typeof meta.address === 'string' ? meta.address : null;
    placeLabel = label || address || message?.text || 'Shared location';
  }
  const counterpartName =
    raw.counterpartName ||
    raw.counterpart?.fullName ||
    [raw.counterpart?.firstName, raw.counterpart?.lastName].filter(Boolean).join(' ').trim() ||
    undefined;
  return {
    conversationId,
    messageId,
    createdAt: raw.createdAt ?? message?.createdAt ?? 0,
    type,
    text: raw.text ?? message?.text ?? '',
    highlight: raw.highlight,
    archived: raw.archived,
    counterpartName,
    carLabel: raw.carLabel,
    dateRangeLabel: raw.dateRangeLabel,
    imageUrl,
    placeLabel,
  };
}

export type SavedReply = {
  id: string;
  title: string;
  text: string;
};

export type HostMessagingSettings = {
  autoMessages?: Record<string, { enabled?: boolean; text?: string } | null>;
  savedReplies?: SavedReply[];
};

export async function listConversations(opts?: {
  archived?: boolean;
  filter?: InboxFilter;
}): Promise<Conversation[]> {
  const qs = new URLSearchParams();
  if (opts?.archived) qs.set('archived', 'true');
  if (opts?.filter && opts.filter !== 'all') qs.set('filter', opts.filter);
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch<Conversation[]>(`v1/conversations${suffix}`, { method: 'GET' });
}

/** The trip's conversation between guest and host, created on first use. */
export async function openBookingConversation(bookingId: string): Promise<Conversation> {
  return apiFetch<Conversation>(`v1/conversations/booking/${encodeURIComponent(bookingId)}`, {
    method: 'POST',
    json: {},
  });
}

export async function getConversation(id: string): Promise<Conversation> {
  return apiFetch<Conversation>(`v1/conversations/${encodeURIComponent(id)}`, { method: 'GET' });
}

export async function listMessages(
  conversationId: string,
  opts?: { before?: number; take?: number },
): Promise<{ messages: ChatMessage[]; hasMore: boolean }> {
  const qs = new URLSearchParams();
  if (opts?.before) qs.set('before', String(opts.before));
  if (opts?.take) qs.set('take', String(opts.take));
  const suffix = qs.toString() ? `?${qs.toString()}` : '';
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/messages${suffix}`,
    { method: 'GET' },
  );
}

export async function sendMessage(
  conversationId: string,
  text: string,
): Promise<ChatMessage> {
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/messages`,
    { method: 'POST', json: { text } },
  );
}

export async function sendPhotoMessage(
  conversationId: string,
  file: Blob,
  filename = `chat-${Date.now()}.jpg`,
): Promise<ChatMessage> {
  const form = new FormData();
  form.append('file', file, filename);
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/messages/photo`,
    { method: 'POST', body: form },
  );
}

export async function sendLocationMessage(
  conversationId: string,
  body: { lat: number; lng: number; label?: string; address?: string },
): Promise<ChatMessage> {
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/messages/location`,
    { method: 'POST', json: body },
  );
}

export async function markConversationRead(
  conversationId: string,
): Promise<{ unreadCount: number }> {
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/read`,
    { method: 'POST', json: {} },
  );
}

export async function setConversationArchived(
  conversationId: string,
  archived: boolean,
): Promise<Conversation> {
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/archive`,
    { method: 'POST', json: { archived } },
  );
}

export async function setConversationMuted(
  conversationId: string,
  muted: boolean,
): Promise<Conversation> {
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/mute`,
    { method: 'POST', json: { muted } },
  );
}

export async function reportConversation(
  conversationId: string,
  message: string,
): Promise<{ caseNumber?: string }> {
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/report`,
    { method: 'POST', json: { message } },
  );
}

export async function blockConversationCounterpart(
  conversationId: string,
): Promise<{ ok?: boolean } | Conversation> {
  return apiFetch(
    `v1/conversations/${encodeURIComponent(conversationId)}/block`,
    { method: 'POST', json: {} },
  );
}

export async function conversationsUnreadCount(): Promise<number> {
  const res = await apiFetch<{ count: number }>('v1/conversations/unread-count', {
    method: 'GET',
  });
  return Number(res?.count) || 0;
}

export async function searchMessages(opts: {
  q: string;
  type?: SearchType;
  take?: number;
}): Promise<{ results: MessageSearchHit[] }> {
  const qs = new URLSearchParams();
  qs.set('q', opts.q);
  qs.set('type', opts.type || 'everything');
  if (opts.take) qs.set('take', String(opts.take));
  const res = await apiFetch<{ results?: ApiMessageSearchHit[] }>(
    `v1/messaging/search?${qs.toString()}`,
    { method: 'GET' },
  );
  const results = (res.results || [])
    .map(normalizeSearchHit)
    .filter((row): row is MessageSearchHit => !!row);
  return { results };
}

export async function getHostMessagingSettings(): Promise<HostMessagingSettings> {
  return apiFetch<HostMessagingSettings>('v1/messaging/host-settings', { method: 'GET' });
}

export async function putHostMessagingSettings(
  autoMessages: HostMessagingSettings['autoMessages'],
): Promise<HostMessagingSettings> {
  return apiFetch<HostMessagingSettings>('v1/messaging/host-settings', {
    method: 'PUT',
    json: { autoMessages },
  });
}

export async function createSavedReply(body: {
  title: string;
  text: string;
}): Promise<HostMessagingSettings> {
  return apiFetch<HostMessagingSettings>('v1/messaging/host-settings/saved-replies', {
    method: 'POST',
    json: body,
  });
}

export async function updateSavedReply(
  id: string,
  body: { title?: string; text?: string },
): Promise<HostMessagingSettings> {
  return apiFetch<HostMessagingSettings>(
    `v1/messaging/host-settings/saved-replies/${encodeURIComponent(id)}`,
    { method: 'PATCH', json: body },
  );
}

export async function deleteSavedReply(id: string): Promise<HostMessagingSettings> {
  return apiFetch<HostMessagingSettings>(
    `v1/messaging/host-settings/saved-replies/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
  );
}
