/** Mirrors apps/api messaging-rules DEFAULT_AUTO_MESSAGES + app KIND_LABELS. */

export type AutoMessageKind = 'booked' | 'day_before' | 'before_return' | 'after_checkout';

export type AutoMessageRow = { enabled: boolean; text: string };

export const AUTO_MESSAGE_TOKENS = [
  '{guest}',
  '{car}',
  '{pickup_time}',
  '{address}',
  '{check_in_instructions}',
  '{return_time}',
] as const;

/** Capturing split for `{token}` fill-ins, including underscores (`pickup_time`). */
export const AUTO_MESSAGE_TOKEN_RE = /(\{[a-z_]+\})/gi;

export function isAutoMessageToken(part: string): boolean {
  return /^\{[a-z_]+\}$/i.test(part);
}

/** Preview parts: plain text or a fill-in chip label (braces stripped). */
export function highlightAutoMessageTokens(
  text: string,
): Array<{ type: 'text' | 'token'; value: string }> {
  return text.split(AUTO_MESSAGE_TOKEN_RE).filter(Boolean).map((part) =>
    isAutoMessageToken(part)
      ? { type: 'token', value: part.replace(/[{}]/g, '') }
      : { type: 'text', value: part },
  );
}

export const DEFAULT_AUTO_MESSAGES: Record<AutoMessageKind, AutoMessageRow> = {
  booked: {
    enabled: true,
    text: "Hi {guest}! Thanks for booking my {car}. I'll send pickup details the day before.",
  },
  day_before: {
    enabled: true,
    text: 'Pickup is at {pickup_time} at {address}. {check_in_instructions}',
  },
  before_return: {
    enabled: true,
    text: 'Quick reminder: return by {return_time}. Please top up the fuel and take your check-out photos.',
  },
  after_checkout: {
    enabled: false,
    text: 'Thanks for taking care of the {car}, {guest}! A review would mean a lot.',
  },
};

export const AUTO_MESSAGE_TRIGGERS: Array<{
  kind: AutoMessageKind;
  title: string;
  timing: string;
}> = [
  { kind: 'booked', title: 'When a trip is booked', timing: 'Right away' },
  { kind: 'day_before', title: 'Day before pickup', timing: '6:00 PM the day before' },
  { kind: 'before_return', title: 'Before the return', timing: '2 hours before return' },
  { kind: 'after_checkout', title: 'After the trip', timing: '1 hour after check-out' },
];

export function normalizeAutoMessages(
  raw: Record<string, { enabled?: boolean; text?: string } | null | undefined> | null | undefined,
): Record<AutoMessageKind, AutoMessageRow> {
  const out = { ...DEFAULT_AUTO_MESSAGES };
  for (const kind of Object.keys(DEFAULT_AUTO_MESSAGES) as AutoMessageKind[]) {
    const row = raw?.[kind];
    if (!row) continue;
    out[kind] = {
      enabled: row.enabled ?? DEFAULT_AUTO_MESSAGES[kind].enabled,
      text:
        typeof row.text === 'string' && row.text.trim()
          ? row.text
          : DEFAULT_AUTO_MESSAGES[kind].text,
    };
  }
  return out;
}

/** Only keys whose enabled/text differ from baseline. Empty → null (send nothing). */
export function changedAutoMessages(
  baseline: Record<AutoMessageKind, AutoMessageRow>,
  current: Record<AutoMessageKind, AutoMessageRow>,
): Record<string, AutoMessageRow> | null {
  const patch: Record<string, AutoMessageRow> = {};
  for (const kind of Object.keys(DEFAULT_AUTO_MESSAGES) as AutoMessageKind[]) {
    const a = baseline[kind];
    const b = current[kind];
    if (!a || !b) continue;
    if (a.enabled !== b.enabled || a.text !== b.text) {
      patch[kind] = { enabled: b.enabled, text: b.text };
    }
  }
  return Object.keys(patch).length ? patch : null;
}
