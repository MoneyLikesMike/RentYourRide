/**
 * Parse SES bounce/complaint payloads delivered via SNS (configuration-set events
 * or classic identity notifications). Only permanent bounces and complaints mark
 * addresses undeliverable — soft/transient bounces do not.
 */

export type SesUndeliverableHit = {
  email: string;
  reason: 'bounce' | 'complaint';
};

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  return email.includes('@') ? email : null;
}

/** Permanent / hard bounce only (SES BounceType Permanent). */
function isPermanentBounce(bounce: Record<string, unknown>): boolean {
  return String(bounce.bounceType ?? '') === 'Permanent';
}

function emailsFromBouncedRecipients(bounce: Record<string, unknown>): string[] {
  const rows = bounce.bouncedRecipients;
  if (!Array.isArray(rows)) return [];
  const out: string[] = [];
  for (const row of rows) {
    const rec = asRecord(row);
    const email = normalizeEmail(rec?.emailAddress ?? rec?.email);
    if (email) out.push(email);
  }
  return out;
}

function emailsFromComplainedRecipients(complaint: Record<string, unknown>): string[] {
  const rows = complaint.complainedRecipients;
  if (!Array.isArray(rows)) return [];
  const out: string[] = [];
  for (const row of rows) {
    const rec = asRecord(row);
    const email = normalizeEmail(rec?.emailAddress ?? rec?.email);
    if (email) out.push(email);
  }
  return out;
}

/**
 * Accepts the inner SES JSON (after SNS Message is parsed), or a classic
 * notification object with notificationType Bounce|Complaint.
 */
export function extractUndeliverableEmails(payload: unknown): SesUndeliverableHit[] {
  const root = asRecord(payload);
  if (!root) return [];

  const hits: SesUndeliverableHit[] = [];
  const seen = new Set<string>();
  const add = (email: string, reason: 'bounce' | 'complaint') => {
    if (seen.has(email)) return;
    seen.add(email);
    hits.push({ email, reason });
  };

  // Configuration-set event publishing: { eventType, bounce|complaint, mail }
  const eventType = String(root.eventType ?? root.notificationType ?? '').toLowerCase();

  const bounce = asRecord(root.bounce);
  if (bounce && (eventType === 'bounce' || root.bounce)) {
    if (isPermanentBounce(bounce)) {
      for (const email of emailsFromBouncedRecipients(bounce)) add(email, 'bounce');
    }
  }

  const complaint = asRecord(root.complaint);
  if (complaint && (eventType === 'complaint' || root.complaint)) {
    for (const email of emailsFromComplainedRecipients(complaint)) add(email, 'complaint');
  }

  return hits;
}

/** SNS envelope → undeliverable hits (empty for SubscriptionConfirmation / non-events). */
export function extractUndeliverableFromSnsMessage(body: unknown): {
  kind: 'SubscriptionConfirmation' | 'UnsubscribeConfirmation' | 'Notification' | 'unknown';
  subscribeUrl?: string;
  hits: SesUndeliverableHit[];
} {
  const root = asRecord(body);
  if (!root) return { kind: 'unknown', hits: [] };
  const type = String(root.Type ?? '');
  if (type === 'SubscriptionConfirmation' || type === 'UnsubscribeConfirmation') {
    return {
      kind: type,
      subscribeUrl: typeof root.SubscribeURL === 'string' ? root.SubscribeURL : undefined,
      hits: [],
    };
  }
  if (type !== 'Notification') return { kind: 'unknown', hits: [] };

  let inner: unknown = root.Message;
  if (typeof inner === 'string') {
    try {
      inner = JSON.parse(inner);
    } catch {
      return { kind: 'Notification', hits: [] };
    }
  }
  return { kind: 'Notification', hits: extractUndeliverableEmails(inner) };
}
