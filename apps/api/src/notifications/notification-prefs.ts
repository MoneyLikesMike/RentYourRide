/** Topic + channel preferences for Section 5 notifications. */

export type NotificationTopic =
  | 'trips'
  | 'messages'
  | 'hosting'
  | 'reminders'
  | 'account'
  | 'news';

export type NotificationSettingsShape = {
  textNotif?: boolean;
  emailNotif?: boolean;
  pushNotif?: boolean;
  messages?: boolean;
  hosting?: boolean;
  reminders?: boolean;
  news?: boolean;
  newsConsentAt?: string | null;
};

export const NOTIFICATION_TOPIC_DEFAULTS = {
  messages: true,
  hosting: true,
  reminders: true,
  news: false,
} as const;

/** Unset channel defaults ON; topic defaults from NOTIFICATION_TOPIC_DEFAULTS. */
export function resolveNotificationPrefs(settings?: NotificationSettingsShape | null) {
  return {
    textNotif: settings?.textNotif !== false,
    emailNotif: settings?.emailNotif !== false,
    pushNotif: settings?.pushNotif !== false,
    messages: settings?.messages !== false,
    hosting: settings?.hosting !== false,
    reminders: settings?.reminders !== false,
    news: settings?.news === true,
    newsConsentAt: settings?.newsConsentAt ?? null,
  };
}

export function normalizeNotificationSettings(
  settings: NotificationSettingsShape | null | undefined,
): Required<
  Pick<
    NotificationSettingsShape,
    'textNotif' | 'emailNotif' | 'pushNotif' | 'messages' | 'hosting' | 'reminders' | 'news'
  >
> & { newsConsentAt: string | null } {
  const r = resolveNotificationPrefs(settings);
  return {
    textNotif: r.textNotif,
    emailNotif: r.emailNotif,
    pushNotif: r.pushNotif,
    messages: r.messages,
    hosting: r.hosting,
    reminders: r.reminders,
    news: r.news,
    newsConsentAt: r.newsConsentAt,
  };
}

/**
 * Whether the topic switch allows this notification.
 * trips + account have no opt-out switch (always allowed as a topic).
 * news is email-only and gated by the news switch (handled separately).
 */
export function topicAllows(
  topic: NotificationTopic | undefined,
  prefs: ReturnType<typeof resolveNotificationPrefs>,
): boolean {
  if (!topic || topic === 'trips' || topic === 'account') return true;
  if (topic === 'messages') return prefs.messages;
  if (topic === 'hosting') return prefs.hosting;
  if (topic === 'reminders') return prefs.reminders;
  if (topic === 'news') return prefs.news;
  return true;
}

/** Trips and account always send email even when emailNotif is off. */
export function alwaysEmailTopic(topic: NotificationTopic | undefined): boolean {
  return topic === 'trips' || topic === 'account';
}
