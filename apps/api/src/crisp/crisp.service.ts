import { createHmac } from 'crypto';
import { ForbiddenException, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isTestAccountEmail } from '../admin/admin-test-account';

const CRISP_API = 'https://api.crisp.chat/v1';
const MAX_RETRIES = 3;

export type CrispConversationState = 'waiting' | 'unresolved';

export type CrispConversationRow = {
  sessionId: string;
  state: string;
  subject: string | null;
  nickname: string | null;
  email: string | null;
  segments: string[];
  updatedAt: number | null;
  createdAt: number | null;
  waitingSince: number | null;
  waitingMs: number | null;
  inboxUrl: string;
};

export type CrispMemberSummary = {
  peopleId: string | null;
  email: string | null;
  lastChatAt: string | null;
  lastSessionId: string | null;
  totalConversations: number;
  waitingConversations: number;
  inboxUrl: string | null;
  conversationUrl: string | null;
};

export type CrispMetaInput = {
  email?: string | null;
  nickname?: string | null;
  phone?: string | null;
  subject?: string | null;
  segments?: string[];
};

type CrispJson = {
  error?: boolean;
  reason?: string;
  data?: unknown;
};

/**
 * B12: server-side Crisp REST. Never log token values — only whether they are present.
 * Failures return null / empty and never throw to callers (except admin test-account safety).
 */
@Injectable()
export class CrispService implements OnModuleInit {
  private readonly logger = new Logger(CrispService.name);
  private verifyKeyCache: { key: string; at: number } | null = null;

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    this.logger.log(this.isConfigured() ? 'Crisp: configured' : 'Crisp: not configured');
  }

  isConfigured(): boolean {
    return !!(this.websiteId() && this.tokenId() && this.tokenKey());
  }

  websiteId(): string | null {
    const value = this.config.get<string>('CRISP_WEBSITE_ID')?.trim();
    return value || null;
  }

  /** Token identifier — for Authorization Basic only; never log. */
  tokenId(): string | null {
    const value = this.config.get<string>('CRISP_TOKEN_ID')?.trim();
    return value || null;
  }

  /** Token key — for Authorization Basic only; never log. */
  tokenKey(): string | null {
    const value = this.config.get<string>('CRISP_TOKEN_KEY')?.trim();
    return value || null;
  }

  /** Bedev shares the real Crisp inbox — only message test accounts there. */
  isBedevSafetyOn(): boolean {
    const pub = (this.config.get<string>('PUBLIC_BASE_URL') || '').toLowerCase();
    if (pub.includes('bedev')) return true;
    const flag = (this.config.get<string>('CRISP_TEST_SAFETY') || '').trim();
    return flag === '1' || flag.toLowerCase() === 'true';
  }

  assertCanMessageMember(email: string | null | undefined): void {
    if (!this.isBedevSafetyOn()) return;
    if (isTestAccountEmail(email)) return;
    throw new ForbiddenException(
      'Crisp messages from admindev only go to test accounts',
    );
  }

  canCreateForMember(email: string | null | undefined): boolean {
    if (!this.isBedevSafetyOn()) return true;
    return isTestAccountEmail(email);
  }

  inboxUrl(sessionId?: string | null): string | null {
    const wid = this.websiteId();
    if (!wid) return null;
    if (sessionId) {
      return `https://app.crisp.chat/website/${wid}/inbox/${encodeURIComponent(sessionId)}/`;
    }
    return `https://app.crisp.chat/website/${wid}/inbox/`;
  }

  withBedevSubject(subject: string): string {
    const trimmed = subject.trim();
    if (!this.isBedevSafetyOn()) return trimmed;
    if (trimmed.startsWith('[TEST]')) return trimmed;
    return `[TEST] ${trimmed}`;
  }

  withBedevSegments(segments: string[]): string[] {
    const out = [...segments.map((s) => String(s || '').trim().toLowerCase()).filter(Boolean)];
    if (this.isBedevSafetyOn() && !out.includes('test')) out.unshift('test');
    return [...new Set(out)];
  }

  topicSegment(topic: string): string {
    return String(topic || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'support';
  }

  /**
   * Create a conversation, set meta, post the member's first message.
   * Returns session_id or null on any failure (never throws).
   */
  async createSupportConversation(input: {
    userId?: string | null;
    email: string;
    nickname?: string | null;
    phone?: string | null;
    subject: string;
    segments: string[];
    message: string;
    photoUrls?: string[];
  }): Promise<string | null> {
    if (!this.isConfigured()) return null;
    if (!this.canCreateForMember(input.email)) {
      this.logger.warn('Crisp create skipped: non-test account on bedev');
      return null;
    }
    try {
      const sessionId = await this.createConversation();
      if (!sessionId) return null;
      const subject = this.withBedevSubject(input.subject);
      const segments = this.withBedevSegments(input.segments);
      await this.updateConversationMeta(sessionId, {
        email: input.email,
        nickname: input.nickname,
        phone: input.phone,
        subject,
        segments,
      });
      if (input.userId) {
        await this.linkPeopleUserId(input.email, input.userId);
      }
      const lines = [input.message.trim()];
      const photos = (input.photoUrls || []).filter(Boolean);
      if (photos.length) {
        lines.push('', 'Photos:');
        for (const url of photos) lines.push(url);
      }
      const ok = await this.sendMessage(sessionId, {
        from: 'user',
        content: lines.join('\n'),
        origin: 'email',
      });
      return ok ? sessionId : null;
    } catch (err) {
      this.logger.warn(`Crisp createSupportConversation failed: ${errMessage(err)}`);
      return null;
    }
  }

  async createConversation(): Promise<string | null> {
    const data = await this.request<Record<string, unknown>>('POST', '/conversation');
    const sessionId = typeof data?.session_id === 'string' ? data.session_id : null;
    return sessionId;
  }

  async updateConversationMeta(sessionId: string, meta: CrispMetaInput): Promise<boolean> {
    const body: Record<string, unknown> = {};
    if (meta.email) body.email = meta.email;
    if (meta.nickname) body.nickname = meta.nickname;
    if (meta.phone) body.phone = meta.phone;
    if (meta.subject != null) body.subject = meta.subject;
    if (meta.segments?.length) body.segments = meta.segments;
    const data = await this.request('PATCH', `/conversation/${encodeURIComponent(sessionId)}/meta`, body);
    return data != null;
  }

  async sendMessage(
    sessionId: string,
    input: { from: 'user' | 'operator'; content: string; origin?: string },
  ): Promise<boolean> {
    const body = {
      type: 'text',
      from: input.from,
      origin: input.origin || (input.from === 'operator' ? 'chat' : 'email'),
      content: input.content,
    };
    const data = await this.request(
      'POST',
      `/conversation/${encodeURIComponent(sessionId)}/message`,
      body,
    );
    return data != null;
  }

  async listConversations(state: CrispConversationState): Promise<CrispConversationRow[]> {
    if (!this.isConfigured()) return [];
    try {
      const query =
        state === 'waiting'
          ? 'order_date_waiting=1&per_page=50&include_empty=0'
          : 'filter_not_resolved=1&order_date_updated=1&per_page=50&include_empty=0';
      const data = await this.request<unknown[]>('GET', `/conversations/1?${query}`);
      const rows = Array.isArray(data) ? data : [];
      const mapped = rows.map((raw) => this.mapConversation(raw)).filter(Boolean) as CrispConversationRow[];
      if (state === 'waiting') {
        return mapped
          .filter((r) => r.state === 'pending' || (r.waitingMs != null && r.waitingMs > 0))
          .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      }
      return mapped
        .filter((r) => r.state !== 'resolved')
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } catch (err) {
      this.logger.warn(`Crisp listConversations failed: ${errMessage(err)}`);
      return [];
    }
  }

  async oldestWaitingMs(): Promise<{ count: number; oldestWaitingMs: number | null }> {
    const waiting = await this.listConversations('waiting');
    if (!waiting.length) return { count: 0, oldestWaitingMs: null };
    let oldest: number | null = null;
    for (const row of waiting) {
      const ms = row.waitingMs;
      if (ms == null) continue;
      if (oldest == null || ms > oldest) oldest = ms;
    }
    return { count: waiting.length, oldestWaitingMs: oldest };
  }

  async getMemberSummary(input: {
    userId: string;
    email: string | null | undefined;
  }): Promise<CrispMemberSummary> {
    const empty: CrispMemberSummary = {
      peopleId: null,
      email: input.email || null,
      lastChatAt: null,
      lastSessionId: null,
      totalConversations: 0,
      waitingConversations: 0,
      inboxUrl: this.inboxUrl(),
      conversationUrl: null,
    };
    if (!this.isConfigured()) return empty;
    try {
      const people =
        (await this.findPeopleByUserId(input.userId)) ||
        (input.email ? await this.findPeopleByEmail(input.email) : null);

      if (people?.peopleId && input.userId) {
        await this.setPeopleUserId(people.peopleId, input.userId);
      }

      const bySession = new Map<string, CrispConversationRow>();
      if (people?.peopleId) {
        for (const row of await this.listPeopleConversations(people.peopleId)) {
          bySession.set(row.sessionId, row);
        }
      }
      if (input.email) {
        for (const row of await this.searchConversationsByEmail(input.email)) {
          bySession.set(row.sessionId, row);
        }
        if (bySession.size === 0) {
          const normalized = input.email.trim().toLowerCase();
          for (const row of await this.listConversations('unresolved')) {
            if ((row.email || '').trim().toLowerCase() === normalized) {
              bySession.set(row.sessionId, row);
            }
          }
          for (const row of await this.listConversations('waiting')) {
            if ((row.email || '').trim().toLowerCase() === normalized) {
              bySession.set(row.sessionId, row);
            }
          }
        }
      }

      const conversations = [...bySession.values()].sort(
        (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
      );
      let waiting = 0;
      let last: CrispConversationRow | null = conversations[0] || null;
      for (const row of conversations) {
        if (row.state === 'pending' || (row.waitingMs != null && row.waitingMs > 0)) waiting += 1;
      }
      return {
        peopleId: people?.peopleId || null,
        email: people?.email || input.email || null,
        lastChatAt: last?.updatedAt ? new Date(last.updatedAt).toISOString() : null,
        lastSessionId: last?.sessionId || null,
        totalConversations: conversations.length,
        waitingConversations: waiting,
        inboxUrl: this.inboxUrl(),
        conversationUrl: last?.sessionId ? this.inboxUrl(last.sessionId) : this.inboxUrl(),
      };
    } catch (err) {
      this.logger.warn(`Crisp getMemberSummary failed: ${errMessage(err)}`);
      return empty;
    }
  }

  /**
   * Send an operator message to the member's latest conversation, or start a new one.
   * Throws ForbiddenException for non-test accounts on bedev. Returns null on Crisp failure.
   */
  async sendOperatorMessage(input: {
    userId: string;
    email: string;
    nickname?: string | null;
    phone?: string | null;
    text: string;
    template?: string | null;
  }): Promise<{ sessionId: string } | null> {
    this.assertCanMessageMember(input.email);
    if (!this.isConfigured()) return null;
    try {
      const summary = await this.getMemberSummary({ userId: input.userId, email: input.email });
      let sessionId = summary.lastSessionId;
      if (!sessionId) {
        sessionId = await this.createConversation();
        if (!sessionId) return null;
        const subject = this.withBedevSubject(
          input.template ? `Message · ${input.template}` : 'Message from Rent Your Ride',
        );
        await this.updateConversationMeta(sessionId, {
          email: input.email,
          nickname: input.nickname,
          phone: input.phone,
          subject,
          segments: this.withBedevSegments(['admin-message']),
        });
      } else {
        await this.updateConversationMeta(sessionId, {
          email: input.email,
          nickname: input.nickname,
          phone: input.phone,
        });
      }
      await this.linkPeopleUserId(input.email, input.userId);
      const ok = await this.sendMessage(sessionId, {
        from: 'operator',
        content: input.text.trim(),
        origin: 'chat',
      });
      return ok ? { sessionId } : null;
    } catch (err) {
      if (err instanceof ForbiddenException) throw err;
      this.logger.warn(`Crisp sendOperatorMessage failed: ${errMessage(err)}`);
      return null;
    }
  }

  /** HMAC-SHA256 email signature for widget identity verification. Never returns the secret. */
  async emailSignature(email: string): Promise<string | null> {
    const trimmed = email.trim().toLowerCase();
    if (!trimmed || !this.isConfigured()) return null;
    try {
      const key = await this.verifyKey();
      if (!key) return null;
      return createHmac('sha256', key).update(trimmed).digest('hex');
    } catch (err) {
      this.logger.warn(`Crisp emailSignature failed: ${errMessage(err)}`);
      return null;
    }
  }

  private async verifyKey(): Promise<string | null> {
    const envKey = this.config.get<string>('CRISP_IDENTITY_SECRET')?.trim();
    if (envKey) return envKey;
    const now = Date.now();
    if (this.verifyKeyCache && now - this.verifyKeyCache.at < 60 * 60 * 1000) {
      return this.verifyKeyCache.key;
    }
    const data = await this.request<{ secret?: string } | string>('GET', '/verify/key');
    const secret =
      typeof data === 'string'
        ? data
        : typeof data?.secret === 'string'
          ? data.secret
          : null;
    if (!secret) return null;
    this.verifyKeyCache = { key: secret, at: now };
    return secret;
  }

  private async findPeopleByEmail(email: string): Promise<{ peopleId: string; email: string } | null> {
    const normalized = email.trim().toLowerCase();
    const candidates = [normalized, `email:${normalized}`];
    for (const id of candidates) {
      const data = await this.request<Record<string, unknown>>(
        'GET',
        `/people/profile/${encodeURIComponent(id)}`,
      );
      if (!data) continue;
      const peopleId = typeof data.people_id === 'string' ? data.people_id : null;
      if (!peopleId) continue;
      return { peopleId, email: normalized };
    }
    const search = await this.request<unknown[]>(
      'GET',
      `/people/profiles/1?per_page=20&search_text=${encodeURIComponent(normalized)}`,
    );
    for (const raw of Array.isArray(search) ? search : []) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as Record<string, unknown>;
      const rowEmail = typeof row.email === 'string' ? row.email.trim().toLowerCase() : '';
      if (rowEmail !== normalized) continue;
      const peopleId = typeof row.people_id === 'string' ? row.people_id : null;
      if (peopleId) return { peopleId, email: normalized };
    }
    return null;
  }

  private async findPeopleByUserId(
    userId: string,
  ): Promise<{ peopleId: string; email: string | null } | null> {
    const filter = encodeURIComponent(JSON.stringify([{ data: { ryr_user_id: userId } }]));
    const data = await this.request<unknown[]>(
      'GET',
      `/people/profiles/1?per_page=20&search_filter=${filter}`,
    );
    const rows = Array.isArray(data) ? data : [];
    for (const raw of rows) {
      if (!raw || typeof raw !== 'object') continue;
      const row = raw as Record<string, unknown>;
      const peopleId = typeof row.people_id === 'string' ? row.people_id : null;
      if (!peopleId) continue;
      const email = typeof row.email === 'string' ? row.email : null;
      return { peopleId, email };
    }
    return null;
  }

  private async searchConversationsByEmail(email: string): Promise<CrispConversationRow[]> {
    const normalized = email.trim().toLowerCase();
    if (!normalized) return [];
    const data = await this.request<unknown[]>(
      'GET',
      `/conversations/1?per_page=50&include_empty=0&search_type=text&search_query=${encodeURIComponent(normalized)}`,
    );
    const rows = Array.isArray(data) ? data : [];
    return rows
      .map((raw) => this.mapConversation(raw))
      .filter((row): row is CrispConversationRow => {
        if (!row) return false;
        return (row.email || '').trim().toLowerCase() === normalized;
      });
  }

  private async linkPeopleUserId(email: string, userId: string): Promise<void> {
    const people = await this.findPeopleByEmail(email);
    if (!people?.peopleId) return;
    await this.setPeopleUserId(people.peopleId, userId);
  }

  private async setPeopleUserId(peopleId: string, userId: string): Promise<void> {
    await this.request('PATCH', `/people/data/${encodeURIComponent(peopleId)}`, {
      data: { ryr_user_id: userId },
    });
  }

  private async listPeopleConversations(peopleId: string): Promise<CrispConversationRow[]> {
    const data = await this.request<unknown[]>(
      'GET',
      `/people/conversations/${encodeURIComponent(peopleId)}/1?per_page=50`,
    );
    const rows = Array.isArray(data) ? data : [];
    return rows.map((raw) => this.mapConversation(raw)).filter(Boolean) as CrispConversationRow[];
  }

  private mapConversation(raw: unknown): CrispConversationRow | null {
    if (!raw || typeof raw !== 'object') return null;
    const row = raw as Record<string, unknown>;
    const sessionId =
      (typeof row.session_id === 'string' && row.session_id) ||
      (typeof row.sessionId === 'string' && row.sessionId) ||
      null;
    if (!sessionId) return null;
    const meta = (row.meta && typeof row.meta === 'object' ? row.meta : {}) as Record<
      string,
      unknown
    >;
    const createdAt = num(row.created_at) ?? num(row.createdAt);
    const updatedAt = num(row.updated_at) ?? num(row.updatedAt) ?? createdAt;
    const waitingSince = num(row.waiting_since) ?? num(row.waitingSince);
    const waitingMs =
      waitingSince != null ? Math.max(0, Date.now() - waitingSince) : null;
    const segments = Array.isArray(meta.segments)
      ? meta.segments.map((s) => String(s))
      : Array.isArray(row.segments)
        ? row.segments.map((s) => String(s))
        : [];
    return {
      sessionId,
      state: String(row.state || row.status || 'unresolved'),
      subject: str(meta.subject) ?? str(row.subject),
      nickname: str(meta.nickname) ?? str(row.nickname),
      email: str(meta.email) ?? str(row.email),
      segments,
      updatedAt,
      createdAt,
      waitingSince,
      waitingMs,
      inboxUrl: this.inboxUrl(sessionId) || '',
    };
  }

  private async request<T = unknown>(
    method: string,
    path: string,
    body?: Record<string, unknown>,
  ): Promise<T | null> {
    const wid = this.websiteId();
    const id = this.tokenId();
    const key = this.tokenKey();
    if (!wid || !id || !key) return null;

    const url = `${CRISP_API}/website/${encodeURIComponent(wid)}${path}`;
    const auth = Buffer.from(`${id}:${key}`).toString('base64');
    let attempt = 0;
    while (attempt < MAX_RETRIES) {
      attempt += 1;
      try {
        const res = await fetch(url, {
          method,
          headers: {
            Authorization: `Basic ${auth}`,
            'X-Crisp-Tier': 'website',
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: body ? JSON.stringify(body) : undefined,
        });
        if (res.status === 429 || res.status >= 500) {
          const wait = Math.min(4000, 300 * 2 ** (attempt - 1));
          await sleep(wait);
          continue;
        }
        if (!res.ok) {
          this.logger.warn(`Crisp ${method} ${path} → ${res.status}`);
          return null;
        }
        if (res.status === 202 || res.status === 204) {
          return {} as T;
        }
        const json = (await res.json()) as CrispJson;
        if (json?.error) {
          this.logger.warn(`Crisp ${method} ${path} error: ${json.reason || 'unknown'}`);
          return null;
        }
        return (json?.data ?? null) as T;
      } catch (err) {
        if (attempt >= MAX_RETRIES) {
          this.logger.warn(`Crisp ${method} ${path} network: ${errMessage(err)}`);
          return null;
        }
        await sleep(Math.min(4000, 300 * 2 ** (attempt - 1)));
      }
    }
    return null;
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function errMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}

function num(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return null;
}

function str(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const t = value.trim();
  return t || null;
}
