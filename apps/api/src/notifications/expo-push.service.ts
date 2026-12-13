import { Injectable, Logger } from '@nestjs/common';

export type ExpoPushMessage = {
  to: string;
  title?: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: 'default' | null;
  priority?: 'default' | 'normal' | 'high';
  channelId?: string;
};

type ExpoTicket = {
  status: 'ok' | 'error';
  id?: string;
  message?: string;
  details?: { error?: string };
};

export type ExpoPushSendResult = {
  sent: boolean;
  reason?: string;
  /** Tokens Expo reported as DeviceNotRegistered — caller should delete them. */
  deadTokens?: string[];
};

@Injectable()
export class ExpoPushService {
  private readonly log = new Logger(ExpoPushService.name);
  private readonly endpoint = 'https://exp.host/--/api/v2/push/send';

  private isExpoToken(token: string): boolean {
    return token.startsWith('ExponentPushToken[') || token.startsWith('ExpoPushToken[');
  }

  async send(messages: ExpoPushMessage[]): Promise<ExpoPushSendResult> {
    const valid = messages.filter((m) => m.to && this.isExpoToken(m.to));
    if (!valid.length) return { sent: false, reason: 'no_expo_token' };

    const chunks: ExpoPushMessage[][] = [];
    for (let i = 0; i < valid.length; i += 100) {
      chunks.push(valid.slice(i, i + 100));
    }

    let delivered = 0;
    let lastError = '';
    const deadTokens: string[] = [];

    for (const chunk of chunks) {
      const out = await this.sendChunk(chunk, true);
      delivered += out.delivered;
      if (out.lastError) lastError = out.lastError;
      deadTokens.push(...out.deadTokens);
    }

    if (delivered > 0) return { sent: true, deadTokens };
    return { sent: false, reason: lastError || 'push_provider_error', deadTokens };
  }

  /**
   * One request to Expo. Expo refuses a request whose tokens belong to more than one
   * Expo project (PUSH_TOO_MANY_EXPERIENCE_IDS). When that happens the request is split
   * per project (or per message when Expo does not say which is which) and re-sent, so a
   * guest with an old and a new token still gets the push on both.
   */
  private async sendChunk(
    chunk: ExpoPushMessage[],
    mayRegroup: boolean,
  ): Promise<{ delivered: number; lastError: string; deadTokens: string[] }> {
    const result = { delivered: 0, lastError: '', deadTokens: [] as string[] };
    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(
          chunk.map((m) => ({
            to: m.to,
            title: m.title ?? 'Rent Your Ride',
            body: m.body,
            data: m.data ?? {},
            sound: m.sound ?? 'default',
            priority: m.priority ?? 'high',
            ...(m.channelId ? { channelId: m.channelId } : {}),
          })),
        ),
      });
      if (!res.ok) {
        const text = await res.text();
        result.lastError = `http_${res.status}`;
        this.log.warn(`Expo push HTTP ${res.status}: ${text}`);
        if (mayRegroup && chunk.length > 1 && isTooManyExperienceIds(text)) {
          const groups = splitByExperience(text, chunk);
          for (const group of groups) {
            const out = await this.sendChunk(group, false);
            result.delivered += out.delivered;
            if (out.lastError) result.lastError = out.lastError;
            result.deadTokens.push(...out.deadTokens);
          }
        }
        return result;
      }
      const payload = (await res.json()) as { data?: ExpoTicket[] };
      const tickets = payload.data ?? [];
      for (let i = 0; i < tickets.length; i++) {
        const ticket = tickets[i];
        const token = chunk[i]?.to;
        if (ticket.status === 'error') {
          result.lastError = ticket.message ?? ticket.details?.error ?? 'push_ticket_error';
          this.log.warn(`Expo push ticket error: ${result.lastError}`);
          // Expo says this device no longer exists. The caller deletes the token.
          if (ticket.details?.error === 'DeviceNotRegistered' && token) {
            result.deadTokens.push(token);
          }
        } else {
          result.delivered += 1;
        }
      }
    } catch (err) {
      result.lastError = err instanceof Error ? err.message : 'push_provider_error';
      this.log.error('Expo push batch failed', result.lastError);
    }
    return result;
  }
}

export function isTooManyExperienceIds(body: string): boolean {
  return /PUSH_TOO_MANY_EXPERIENCE_IDS/.test(body);
}

/**
 * Split one rejected request into per-project requests. Expo's error body lists the tokens
 * under each project (`details: { "@owner/slug": ["ExponentPushToken[..]", ...] }`). Tokens
 * it does not list are sent on their own, one per request, so none is dropped.
 */
export function splitByExperience(body: string, chunk: ExpoPushMessage[]): ExpoPushMessage[][] {
  const byProject = new Map<string, ExpoPushMessage[]>();
  const placed = new Set<ExpoPushMessage>();
  try {
    const parsed = JSON.parse(body) as {
      errors?: Array<{ code?: string; details?: Record<string, unknown> }>;
    };
    const details = parsed.errors?.find((e) => e.code === 'PUSH_TOO_MANY_EXPERIENCE_IDS')?.details;
    for (const [project, tokens] of Object.entries(details ?? {})) {
      if (!Array.isArray(tokens)) continue;
      const wanted = new Set(tokens.map(String));
      const group = chunk.filter((m) => wanted.has(m.to));
      if (!group.length) continue;
      byProject.set(project, group);
      group.forEach((m) => placed.add(m));
    }
  } catch {
    /* fall through to one-by-one */
  }
  const groups = [...byProject.values()];
  for (const m of chunk) {
    if (!placed.has(m)) groups.push([m]);
  }
  return groups;
}
