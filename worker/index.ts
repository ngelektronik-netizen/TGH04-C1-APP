/**
 * Cloudflare Worker + SQLite Durable Object backend for TG Hilgen 04 C1-Jugend.
 *
 * Serves the exact existing Vite React SPA via Static Assets (`env.ASSETS`) and
 * handles every `/api/*` route natively on Cloudflare (including Web Push via
 * Web Crypto VAPID/RFC 8291, live SSE events, team state relay with IBAN
 * preservation, accounts, visitors, notifications, alerts, revisions, and
 * fussball.de sync) — with zero separate Node.js server required.
 */

import {
  buildVapidKeysFromEnv,
  generateVapidKeys,
  sendWebPushNotification,
  type StoredVapidKeys,
} from './webPush';
import { fetchFussballDePayload } from './fussballDe';

interface CFStorage {
  get<T = unknown>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<boolean>;
}

interface CFDurableObjectState {
  storage: CFStorage;
  waitUntil(promise: Promise<unknown>): void;
}

interface CFFetcher {
  fetch(request: Request): Promise<Response>;
}

interface CFDurableObjectStub {
  fetch(request: Request): Promise<Response>;
}

interface CFDurableObjectNamespace {
  idFromName(name: string): unknown;
  get(id: unknown): CFDurableObjectStub;
}

export interface Env {
  ASSETS: CFFetcher;
  TEAM_HUB: CFDurableObjectNamespace;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
  ALLOWED_ORIGINS?: string;
}

interface PushSubscriptionRecord {
  id: string;
  endpoint: string;
  keys: { p256dh: string; auth: string };
  role: string;
  username: string;
  accountId?: string;
  accountType?: string;
  linkedPlayerId?: string;
  deviceId?: string;
  platform?: string;
  createdAtMs: number;
  updatedAtMs: number;
}

interface PushAnnouncementRecord {
  id: string;
  title: string;
  date: string;
  author: string;
  badge: string;
  content: string;
  isPushNotification?: boolean;
  targetType?: 'all' | 'group' | 'person';
  targetGroup?: 'alle' | 'spieler' | 'trainer' | 'eltern' | 'kasse';
  targetPersonName?: string;
  targetPersonId?: string;
  targetLabel?: string;
  targetTab?: string;
  targetInfoSection?: string;
  targetPollId?: string;
  targetEventId?: string;
  actionLabel?: string;
  createdAtMs: number;
  updatedAtMs?: number;
}

interface MemberAccountRecord {
  id: string;
  username: string;
  displayName: string;
  accountType: 'eltern' | 'spieler' | 'trainer' | 'kasse';
  linkedPlayerId?: string;
  linkedPlayerName?: string;
  passwordHash: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAtMs: number;
  approvedAtMs?: number;
  approvedBy?: string;
  lastLoginAtMs?: number;
  loginCount?: number;
}

interface MemberSecretRecord {
  accountId: string;
  username: string;
  plainPassword: string;
  updatedAtMs: number;
  changedByMember?: boolean;
}

interface PresenceMember {
  sessionId: string;
  name: string;
  role: string;
  lastSeenMs: number;
}

interface VisitorRecord {
  id: string;
  deviceId: string;
  displayName: string;
  role: string;
  accountType?: string;
  deviceSummary: string;
  platform: string;
  browser: string;
  timezone?: string;
  language?: string;
  date: string;
  firstVisitMs: number;
  lastVisitMs: number;
  visitCount: number;
  visitTimes: number[];
  [key: string]: unknown;
}

interface AlertRecord {
  id: string;
  createdAtMs: number;
  status: string;
  [key: string]: unknown;
}

interface TeamStateStore {
  version: number;
  publishId: string;
  updatedAtMs: number;
  updatedByName: string;
  sectionUpdatedAtMs: Record<string, number>;
  sections: Record<string, unknown>;
}

const ALLOWED_TEAM_STATE_SECTIONS = new Set([
  'events',
  'players',
  'officials',
  'tactics',
  'announcements',
  'polls',
  'gallery',
  'sponsors',
  'sales',
  'jerseyWashes',
  'clubProfile',
  'contributions',
  'transactions',
  'standings',
  'carpools',
  'carpoolMatches',
  'carpoolTrainings',
  'calendarSectionOrder',
]);

const DEFAULT_TEAM_STATE: TeamStateStore = {
  version: 0,
  publishId: '',
  updatedAtMs: 0,
  updatedByName: '',
  sectionUpdatedAtMs: {},
  sections: {},
};

function isOriginAllowed(origin: string, extraRaw?: string): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    const host = parsed.hostname.toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return true;
    if (
      host.endsWith('.pages.dev') ||
      host.endsWith('.workers.dev') ||
      host.endsWith('.run.app')
    ) {
      return true;
    }
    const extras = (extraRaw || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    return extras.includes(origin.toLowerCase()) || extras.includes(host);
  } catch {
    return false;
  }
}

function buildCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = (request.headers.get('Origin') || '').trim();
  if (!origin || !isOriginAllowed(origin, env.ALLOWED_ORIGINS)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    Vary: 'Origin',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, Cache-Control',
    'Access-Control-Max-Age': '86400',
  };
}

function jsonResponse(
  data: unknown,
  status = 200,
  extraHeaders: Record<string, string> = {}
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

async function readJsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const text = await request.text();
    if (!text) return {};
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function isValidPushEndpoint(endpoint: string): boolean {
  try {
    const parsed = new URL(endpoint);
    return parsed.protocol === 'https:' && parsed.hostname.length >= 3;
  } catch {
    return false;
  }
}

function hashShortId(value: string): string {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `psub_${(hash >>> 0).toString(36)}_${value.length}`;
}

function parseUserAgentPlatformBrowser(ua: string): { platform: string; browser: string } {
  const lower = ua.toLowerCase();
  const platform = /iphone/.test(lower)
    ? 'iPhone'
    : /ipad/.test(lower)
    ? 'iPad'
    : /android/.test(lower)
    ? 'Android'
    : /windows/.test(lower)
    ? 'Windows'
    : /mac os|macintosh/.test(lower)
    ? 'Mac'
    : 'Browser';
  const browser = /edg\//.test(lower)
    ? 'Edge'
    : /chrome\//.test(lower)
    ? 'Chrome'
    : /safari\//.test(lower) && !/chrome\//.test(lower)
    ? 'Safari'
    : /firefox\//.test(lower)
    ? 'Firefox'
    : 'Browser';
  return { platform, browser };
}

function isAdminVisitorEntry(v: VisitorRecord): boolean {
  const role = String(v.role || '').toLowerCase();
  const name = String(v.displayName || '').toLowerCase();
  return role === 'admin' || role === 'admin2' || name === 'admin' || name.includes('nihat');
}

function doesPushSubMatchAnnouncement(
  sub: PushSubscriptionRecord,
  ann: PushAnnouncementRecord
): boolean {
  const targetType = ann.targetType || 'all';
  if (targetType === 'all') return true;
  const isAdminSub = sub.role === 'admin' || sub.role === 'admin2';
  if (targetType === 'group') {
    const grp = ann.targetGroup || 'alle';
    if (grp === 'alle') return true;
    if (grp === 'trainer') return isAdminSub || sub.role === 'trainer' || sub.accountType === 'trainer';
    if (grp === 'kasse') {
      return isAdminSub || sub.role === 'kasse' || sub.role === 'kassenwart' || sub.accountType === 'kasse';
    }
    if (grp === 'eltern') return isAdminSub || sub.accountType === 'eltern';
    if (grp === 'spieler') {
      return isAdminSub || sub.accountType === 'spieler' || sub.role === 'mitglied' || sub.role === 'trainer';
    }
    return true;
  }
  if (targetType === 'person') {
    if (ann.targetPersonId) {
      const linked = (sub.linkedPlayerId || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (linked.includes(ann.targetPersonId) || sub.accountId === ann.targetPersonId) {
        return true;
      }
    }
    if (ann.targetPersonName) {
      const targetLower = ann.targetPersonName.toLowerCase().trim();
      const firstToken = targetLower.split(/\s+/)[0] || '';
      const subUserLower = (sub.username || '').toLowerCase().trim();
      if (
        subUserLower &&
        (subUserLower === targetLower ||
          subUserLower.includes(targetLower) ||
          (firstToken.length >= 2 && subUserLower.includes(firstToken)))
      ) {
        return true;
      }
    }
    return !ann.targetPersonId && !ann.targetPersonName;
  }
  return true;
}

function mergeOfficialsPreservingPayment(
  existingList: Array<Record<string, unknown>>,
  incomingList: Array<Record<string, unknown>>
): Array<Record<string, unknown>> {
  const prevById = new Map(existingList.map((o) => [String(o.id || ''), o]));
  return incomingList.map((io) => {
    const ioId = String(io.id || '');
    const ex =
      prevById.get(ioId) ||
      (String(io.role || '').toLowerCase().includes('kassenwart')
        ? existingList.find(
            (p) =>
              String(p.role || '').toLowerCase().includes('kassenwart') &&
              String(p.name || '').trim().toLowerCase() ===
                String(io.name || '').trim().toLowerCase()
          )
        : undefined);
    if (!ex) return io;

    const mergeSecretField = (
      field: 'iban' | 'paypal',
      updatedKey: 'ibanUpdatedAtMs' | 'paypalUpdatedAtMs',
      clearedKey: 'ibanClearedAtMs' | 'paypalClearedAtMs'
    ) => {
      const prevVal = String(ex[field] || '').trim();
      const incVal = String(io[field] || '').trim();
      const prevUpdated = Number(ex[updatedKey] || 0);
      const incUpdated = Number(io[updatedKey] || 0);
      const incCleared = Number(io[clearedKey] || 0);

      if (incVal) {
        if (prevVal && prevUpdated > incUpdated && prevUpdated > incCleared) {
          return { val: prevVal, updated: prevUpdated, cleared: undefined as number | undefined };
        }
        return {
          val: incVal,
          updated: incUpdated || prevUpdated || undefined,
          cleared: undefined as number | undefined,
        };
      }
      if (prevVal) {
        if (incCleared > 0 && incCleared >= prevUpdated) {
          return { val: undefined, updated: undefined, cleared: incCleared };
        }
        return { val: prevVal, updated: prevUpdated || undefined, cleared: undefined };
      }
      return { val: undefined, updated: undefined, cleared: incCleared || undefined };
    };

    const iban = mergeSecretField('iban', 'ibanUpdatedAtMs', 'ibanClearedAtMs');
    const paypal = mergeSecretField('paypal', 'paypalUpdatedAtMs', 'paypalClearedAtMs');

    const merged: Record<string, unknown> = {
      ...io,
      phone: String(io.phone || '').trim() ? io.phone : ex.phone || '',
      whatsAppNumber: String(io.whatsAppNumber || '').trim()
        ? io.whatsAppNumber
        : ex.whatsAppNumber || '',
      email: String(io.email || '').trim() ? io.email : ex.email || '',
      photoUrl: io.photoUrl || ex.photoUrl,
    };

    if (iban.val) {
      merged.iban = iban.val;
      if (iban.updated) merged.ibanUpdatedAtMs = iban.updated;
      delete merged.ibanClearedAtMs;
    } else {
      delete merged.iban;
      if (iban.cleared) merged.ibanClearedAtMs = iban.cleared;
    }

    if (paypal.val) {
      merged.paypal = paypal.val;
      if (paypal.updated) merged.paypalUpdatedAtMs = paypal.updated;
      delete merged.paypalClearedAtMs;
    } else {
      delete merged.paypal;
      if (paypal.cleared) merged.paypalClearedAtMs = paypal.cleared;
    }

    return merged;
  });
}

export class TeamHubDurableObject {
  private state: CFDurableObjectState;
  private env: Env;
  private initialized = false;
  private initPromise: Promise<void> | null = null;

  private vapidKeys: StoredVapidKeys | null = null;
  private pushSubs = new Map<string, PushSubscriptionRecord>();
  private dispatchedWebPushKeys = new Set<string>();
  private teamState: TeamStateStore = { ...DEFAULT_TEAM_STATE, sections: {}, sectionUpdatedAtMs: {} };
  private accounts = new Map<string, MemberAccountRecord>();
  private deletedAccountIds = new Set<string>();
  private memberSecrets = new Map<string, MemberSecretRecord>();
  private notifications: PushAnnouncementRecord[] = [];
  private deletedNotificationIds = new Set<string>();
  private visitors = new Map<string, VisitorRecord>();
  private kasseAlerts: AlertRecord[] = [];
  private ackedKasseAlertIds = new Set<string>();
  private rsvpAlerts: AlertRecord[] = [];
  private ackedRsvpAlertIds = new Set<string>();
  private revisions: Array<Record<string, unknown>> = [];

  private activePresence = new Map<string, PresenceMember>();
  private sessionToDevice = new Map<string, string>();
  private sseWriters = new Set<{ write: (chunk: string) => void; close: () => void }>();

  private fussballCache: {
    cachedAtMs: number;
    payload: {
      ok: true;
      standings: unknown[];
      matches: unknown[];
      syncedAt: string;
      sourceUrl: string;
    };
  } | null = null;

  constructor(state: CFDurableObjectState, env: Env) {
    this.state = state;
    this.env = env;
  }

  private async ensureInitialized(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const storage = this.state.storage;

      const envKeys = buildVapidKeysFromEnv(
        this.env.VAPID_PUBLIC_KEY,
        this.env.VAPID_PRIVATE_KEY,
        this.env.VAPID_SUBJECT
      );
      if (envKeys) {
        this.vapidKeys = envKeys;
      } else {
        const storedKeys = await storage.get<StoredVapidKeys>('vapidKeys');
        if (storedKeys?.publicKey && storedKeys?.privateJwk) {
          this.vapidKeys = storedKeys;
        } else {
          this.vapidKeys = await generateVapidKeys(
            this.env.VAPID_SUBJECT || 'mailto:admin@tghilgen04.de'
          );
          await storage.put('vapidKeys', this.vapidKeys);
        }
      }

      const [
        subsArr,
        teamState,
        accsArr,
        delAccsArr,
        secretsArr,
        notifsArr,
        delNotifsArr,
        visitorsArr,
        kasseArr,
        ackedKasseArr,
        rsvpArr,
        ackedRsvpArr,
        revsArr,
      ] = await Promise.all([
        storage.get<PushSubscriptionRecord[]>('pushSubs'),
        storage.get<TeamStateStore>('teamState'),
        storage.get<MemberAccountRecord[]>('accounts'),
        storage.get<string[]>('deletedAccountIds'),
        storage.get<MemberSecretRecord[]>('memberSecrets'),
        storage.get<PushAnnouncementRecord[]>('notifications'),
        storage.get<string[]>('deletedNotificationIds'),
        storage.get<VisitorRecord[]>('visitors'),
        storage.get<AlertRecord[]>('kasseAlerts'),
        storage.get<string[]>('ackedKasseAlertIds'),
        storage.get<AlertRecord[]>('rsvpAlerts'),
        storage.get<string[]>('ackedRsvpAlertIds'),
        storage.get<Array<Record<string, unknown>>>('revisions'),
      ]);

      if (Array.isArray(subsArr)) {
        for (const s of subsArr) {
          if (s?.endpoint && s?.keys?.p256dh && s?.keys?.auth) {
            this.pushSubs.set(s.endpoint, s);
          }
        }
      }
      if (teamState && typeof teamState === 'object') {
        this.teamState = {
          version: Number(teamState.version || 0),
          publishId: String(teamState.publishId || ''),
          updatedAtMs: Number(teamState.updatedAtMs || 0),
          updatedByName: String(teamState.updatedByName || ''),
          sectionUpdatedAtMs: teamState.sectionUpdatedAtMs || {},
          sections: teamState.sections || {},
        };
      }
      if (Array.isArray(accsArr)) {
        for (const a of accsArr) if (a?.id) this.accounts.set(a.id, a);
      }
      if (Array.isArray(delAccsArr)) {
        for (const id of delAccsArr) if (id) this.deletedAccountIds.add(id);
      }
      if (Array.isArray(secretsArr)) {
        for (const sec of secretsArr) if (sec?.accountId) this.memberSecrets.set(sec.accountId, sec);
      }
      if (Array.isArray(notifsArr)) this.notifications = notifsArr.slice(0, 60);
      if (Array.isArray(delNotifsArr)) {
        for (const id of delNotifsArr) if (id) this.deletedNotificationIds.add(id);
      }
      if (Array.isArray(visitorsArr)) {
        for (const v of visitorsArr) if (v?.id) this.visitors.set(v.id, v);
      }
      if (Array.isArray(kasseArr)) this.kasseAlerts = kasseArr.slice(0, 40);
      if (Array.isArray(ackedKasseArr)) {
        for (const id of ackedKasseArr) if (id) this.ackedKasseAlertIds.add(id);
      }
      if (Array.isArray(rsvpArr)) this.rsvpAlerts = rsvpArr.slice(0, 40);
      if (Array.isArray(ackedRsvpArr)) {
        for (const id of ackedRsvpArr) if (id) this.ackedRsvpAlertIds.add(id);
      }
      if (Array.isArray(revsArr)) this.revisions = revsArr.slice(0, 35);

      this.initialized = true;
    })().finally(() => {
      this.initPromise = null;
    });

    return this.initPromise;
  }

  private async savePushSubs() {
    await this.state.storage.put('pushSubs', Array.from(this.pushSubs.values()).slice(-500));
  }

  private async saveAccounts() {
    await Promise.all([
      this.state.storage.put('accounts', Array.from(this.accounts.values()).slice(-500)),
      this.state.storage.put('deletedAccountIds', Array.from(this.deletedAccountIds).slice(-200)),
      this.state.storage.put('memberSecrets', Array.from(this.memberSecrets.values()).slice(-500)),
    ]);
  }

  private async saveNotifications() {
    await Promise.all([
      this.state.storage.put('notifications', this.notifications.slice(0, 60)),
      this.state.storage.put(
        'deletedNotificationIds',
        Array.from(this.deletedNotificationIds).slice(-200)
      ),
    ]);
  }

  private async saveVisitors() {
    await this.state.storage.put('visitors', Array.from(this.visitors.values()).slice(-800));
  }

  private broadcast(
    eventType: 'team_state' | 'accounts' | 'notifications' | 'kasse_alert' | 'rsvp_alert' | 'revisions',
    payload: Record<string, unknown> = {}
  ) {
    const frame = `event: ${eventType}\ndata: ${JSON.stringify({ type: eventType, atMs: Date.now(), ...payload })}\n\n`;
    for (const writer of Array.from(this.sseWriters)) {
      try {
        writer.write(frame);
      } catch {
        this.sseWriters.delete(writer);
      }
    }
  }

  private prunePresence(nowMs: number): PresenceMember[] {
    const cutoff = nowMs - 45000;
    for (const [sid, m] of this.activePresence.entries()) {
      if (m.lastSeenMs < cutoff) this.activePresence.delete(sid);
    }
    return Array.from(this.activePresence.values());
  }

  private countPendingAccounts(): number {
    let count = 0;
    for (const acc of this.accounts.values()) {
      if (acc.status === 'pending') count++;
    }
    return count;
  }

  private async dispatchPushToTargets(
    targets: PushSubscriptionRecord[],
    payloadObj: Record<string, unknown>
  ): Promise<{ sent: number; failed: number }> {
    if (!this.vapidKeys || targets.length === 0) return { sent: 0, failed: 0 };
    const payloadJson = JSON.stringify(payloadObj);
    let sent = 0;
    let failed = 0;
    let mutated = false;

    await Promise.all(
      targets.map(async (sub) => {
        try {
          const result = await sendWebPushNotification(
            { endpoint: sub.endpoint, keys: sub.keys },
            payloadJson,
            this.vapidKeys!
          );
          if (result.ok) {
            sent++;
          } else {
            failed++;
            if (result.status === 400 || result.status === 401 || result.status === 403 || result.status === 404 || result.status === 410) {
              this.pushSubs.delete(sub.endpoint);
              mutated = true;
            }
          }
        } catch {
          failed++;
        }
      })
    );

    if (mutated) await this.savePushSubs();
    return { sent, failed };
  }

  private async dispatchPushForAnnouncement(ann: PushAnnouncementRecord) {
    if (!ann?.id || ann.isPushNotification === false) return { sent: 0, failed: 0 };
    const dispatchKey = `${ann.id}@${ann.updatedAtMs || 0}`;
    if (this.dispatchedWebPushKeys.has(dispatchKey)) return { sent: 0, failed: 0 };
    this.dispatchedWebPushKeys.add(dispatchKey);
    if (this.dispatchedWebPushKeys.size > 400) {
      const first = this.dispatchedWebPushKeys.values().next().value;
      if (first) this.dispatchedWebPushKeys.delete(first);
    }

    const targets = Array.from(this.pushSubs.values()).filter((sub) =>
      doesPushSubMatchAnnouncement(sub, ann)
    );
    const prefix = ann.targetLabel && ann.targetType !== 'all' ? `[${ann.targetLabel}] ` : '';
    const bodyText = `${prefix}${ann.content || ''}`.trim().slice(0, 240);
    return await this.dispatchPushToTargets(targets, {
      title: `TG Hilgen 04 C1 · ${ann.title || 'Neue Mitteilung'}`.slice(0, 120),
      body: bodyText || 'Es gibt eine neue Mitteilung im Team-Portal.',
      icon: '/tgh-app-icon-192.png',
      badge: '/tgh-app-icon-192.png',
      tag: dispatchKey,
      renotify: true,
      requireInteraction:
        ann.badge === 'Wichtig' ||
        ann.badge === 'Spieltag' ||
        Boolean(ann.targetPollId) ||
        ann.targetInfoSection === 'umfrage',
      vibrate: [200, 100, 200],
      timestamp: ann.updatedAtMs || ann.createdAtMs || Date.now(),
      url: '/',
      announcementId: ann.id,
      targetTab: ann.targetTab || 'uebersicht',
      targetInfoSection: ann.targetInfoSection || '',
      targetPollId: ann.targetPollId || '',
    });
  }

  private async dispatchPushForAdminLoginRequest(account: MemberAccountRecord) {
    const adminTargets = Array.from(this.pushSubs.values()).filter(
      (s) => s.role === 'admin' || s.role === 'admin2'
    );
    const typeLabel =
      account.accountType === 'eltern'
        ? 'Eltern'
        : account.accountType === 'trainer'
        ? 'Trainer'
        : account.accountType === 'kasse'
        ? 'Kasse'
        : 'Spieler';
    return await this.dispatchPushToTargets(adminTargets, {
      title: 'TG Hilgen 04 C1 · Neue Login-Anfrage',
      body: `${account.displayName} (${typeLabel}, @${account.username}) wartet auf Freigabe.`,
      icon: '/tgh-app-icon-192.png',
      badge: '/tgh-app-icon-192.png',
      tag: `login-req-${account.id}`,
      renotify: true,
      requireInteraction: true,
      vibrate: [200, 100, 200],
      timestamp: account.createdAtMs || Date.now(),
      url: '/',
      targetTab: 'uebersicht',
    });
  }

  async fetch(request: Request): Promise<Response> {
    await this.ensureInitialized();
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const cors = buildCorsHeaders(request, this.env);

    if (method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    // ─── HEALTH ───
    if (method === 'GET' && path === '/api/health') {
      return jsonResponse({ ok: true, status: 'online', runtime: 'cloudflare-workers', timestamp: Date.now() }, 200, cors);
    }

    // ─── LIVE EVENTS (SSE) ───
    if (method === 'GET' && path === '/api/live-events') {
      const encoder = new TextEncoder();
      let writerEntry: { write: (chunk: string) => void; close: () => void } | null = null;
      let pingTimer: ReturnType<typeof setInterval> | null = null;

      const stream = new ReadableStream<Uint8Array>({
        start: (controller) => {
          const safeWrite = (text: string) => {
            controller.enqueue(encoder.encode(text));
          };
          writerEntry = {
            write: safeWrite,
            close: () => {
              try {
                controller.close();
              } catch {}
            },
          };
          this.sseWriters.add(writerEntry);
          safeWrite(': connected\n\n');
          pingTimer = setInterval(() => {
            try {
              safeWrite(': ping\n\n');
            } catch {
              if (pingTimer) clearInterval(pingTimer);
              if (writerEntry) this.sseWriters.delete(writerEntry);
            }
          }, 25000);
        },
        cancel: () => {
          if (pingTimer) clearInterval(pingTimer);
          if (writerEntry) this.sseWriters.delete(writerEntry);
        },
      });

      return new Response(stream, {
        status: 200,
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
          ...cors,
        },
      });
    }

    // ─── WEB PUSH ───
    if (method === 'GET' && path === '/api/push/vapid-public-key') {
      return jsonResponse({ ok: true, publicKey: this.vapidKeys?.publicKey || '' }, 200, cors);
    }

    if (method === 'GET' && path === '/api/push/status') {
      const devices = Array.from(this.pushSubs.values())
        .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0))
        .slice(0, 100)
        .map((sub) => ({
          id: sub.id,
          username: sub.username || 'Mitglied',
          role: sub.role || 'guest',
          platform: sub.platform || 'Mobil',
          updatedAtMs: sub.updatedAtMs || sub.createdAtMs || 0,
        }));
      return jsonResponse({ ok: true, totalSubscribers: this.pushSubs.size, devices }, 200, cors);
    }

    if (method === 'POST' && path === '/api/push/subscribe') {
      const body = await readJsonBody(request);
      const sub = body.subscription as { endpoint?: string; keys?: { p256dh?: string; auth?: string } } | undefined;
      const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
      const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh.trim() : '';
      const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth.trim() : '';

      if (!endpoint || !isValidPushEndpoint(endpoint) || !p256dh || !auth) {
        return jsonResponse({ ok: false, error: 'Ungültiges Push-Abo.' }, 400, cors);
      }

      const nowMs = Date.now();
      const deviceId = body.deviceId ? String(body.deviceId).trim().slice(0, 80) : undefined;
      if (deviceId) {
        for (const [ep, rec] of this.pushSubs.entries()) {
          if (ep !== endpoint && rec.deviceId && rec.deviceId === deviceId) {
            this.pushSubs.delete(ep);
          }
        }
      }
      const existing = this.pushSubs.get(endpoint);
      this.pushSubs.set(endpoint, {
        id: existing?.id || hashShortId(endpoint),
        endpoint,
        keys: { p256dh, auth },
        role: String(body.role || 'guest').trim().slice(0, 30) || 'guest',
        username: String(body.username || 'Gast').trim().slice(0, 80) || 'Gast',
        accountId: body.accountId ? String(body.accountId).trim().slice(0, 80) : undefined,
        accountType: body.accountType ? String(body.accountType).trim().slice(0, 30) : undefined,
        linkedPlayerId: body.linkedPlayerId ? String(body.linkedPlayerId).trim().slice(0, 80) : undefined,
        deviceId,
        platform: body.platform ? String(body.platform).trim().slice(0, 40) : undefined,
        createdAtMs: existing?.createdAtMs || nowMs,
        updatedAtMs: nowMs,
      });
      await this.savePushSubs();
      return jsonResponse({ ok: true, totalSubscribers: this.pushSubs.size }, 200, cors);
    }

    if (method === 'POST' && path === '/api/push/sync-subscriptions') {
      const body = await readJsonBody(request);
      const role = String(body.role || '').trim();
      if (role !== 'admin' && role !== 'admin2') {
        return jsonResponse({ ok: false, error: 'Nur Admin darf Push-Registrierungen synchronisieren.' }, 403, cors);
      }
      const incoming = Array.isArray(body.registrations) ? body.registrations : [];
      let merged = 0;
      let mutated = false;
      for (const raw of incoming.slice(0, 200)) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        const endpoint = typeof item.endpoint === 'string' ? item.endpoint.trim() : '';
        const p256dh = typeof item.p256dh === 'string' ? item.p256dh.trim() : '';
        const auth = typeof item.auth === 'string' ? item.auth.trim() : '';
        const vapidKey = typeof item.vapidPublicKey === 'string' ? item.vapidPublicKey.trim() : '';
        if (!endpoint || !isValidPushEndpoint(endpoint) || !p256dh || !auth) continue;
        if (vapidKey && this.vapidKeys?.publicKey && vapidKey !== this.vapidKeys.publicKey) continue;

        const existing = this.pushSubs.get(endpoint);
        const updatedAtMs = Number(item.updatedAtMs) || Date.now();
        if (!existing || updatedAtMs > existing.updatedAtMs) {
          this.pushSubs.set(endpoint, {
            id: existing?.id || (typeof item.id === 'string' && item.id ? item.id.slice(0, 64) : hashShortId(endpoint)),
            endpoint,
            keys: { p256dh, auth },
            role: String(item.role || existing?.role || 'guest').trim().slice(0, 30) || 'guest',
            username: String(item.username || existing?.username || 'Mitglied').trim().slice(0, 80) || 'Mitglied',
            accountId: typeof item.accountId === 'string' ? item.accountId.slice(0, 80) : existing?.accountId,
            accountType: typeof item.accountType === 'string' ? item.accountType.slice(0, 30) : existing?.accountType,
            linkedPlayerId: typeof item.linkedPlayerId === 'string' ? item.linkedPlayerId.slice(0, 80) : existing?.linkedPlayerId,
            deviceId: typeof item.deviceId === 'string' ? item.deviceId.slice(0, 80) : existing?.deviceId,
            platform: typeof item.platform === 'string' ? item.platform.slice(0, 40) : existing?.platform,
            createdAtMs: existing?.createdAtMs || Number(item.createdAtMs) || updatedAtMs,
            updatedAtMs,
          });
          merged++;
          mutated = true;
        }
      }
      if (mutated) await this.savePushSubs();
      return jsonResponse({ ok: true, merged, totalSubscribers: this.pushSubs.size }, 200, cors);
    }

    if (method === 'POST' && path === '/api/push/unsubscribe') {
      const body = await readJsonBody(request);
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
      const deviceId = typeof body.deviceId === 'string' ? body.deviceId.trim() : '';
      let changed = false;
      if (endpoint && this.pushSubs.has(endpoint)) {
        this.pushSubs.delete(endpoint);
        changed = true;
      } else if (deviceId) {
        for (const [ep, rec] of this.pushSubs.entries()) {
          if (rec.deviceId && rec.deviceId === deviceId) {
            this.pushSubs.delete(ep);
            changed = true;
          }
        }
      }
      if (changed) await this.savePushSubs();
      return jsonResponse({ ok: true, totalSubscribers: this.pushSubs.size }, 200, cors);
    }

    if (method === 'POST' && path === '/api/push/test') {
      const body = await readJsonBody(request);
      const sendToAll = Boolean(body.sendToAll);
      const actorRole = String(body.actorRole || 'guest').trim();
      const actorName = String(body.actorName || 'Trainerteam').trim().slice(0, 60) || 'Trainerteam';
      const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';

      if (sendToAll && actorRole !== 'admin' && actorRole !== 'admin2' && actorRole !== 'trainer') {
        return jsonResponse({ ok: false, error: 'Nur Admin oder Trainer darf Test-Push an alle senden.' }, 403, cors);
      }

      const targets = sendToAll
        ? Array.from(this.pushSubs.values())
        : endpoint && this.pushSubs.has(endpoint)
        ? [this.pushSubs.get(endpoint)!]
        : [];

      if (targets.length === 0) {
        return jsonResponse(
          { ok: false, sent: 0, failed: 0, totalSubscribers: this.pushSubs.size, error: 'Noch kein aktives Push-Gerät registriert.' },
          200,
          cors
        );
      }

      const res = await this.dispatchPushToTargets(targets, {
        title: 'TG Hilgen 04 C1 · Push aktiv!',
        body: `Test-Nachricht von ${actorName}. Handy- & Desktop-Push funktioniert jetzt auch bei geschlossener App, im Standby & am PC-Monitor!`,
        icon: '/tgh-app-icon-192.png',
        badge: '/tgh-app-icon-192.png',
        tag: `tgh04-test-${Date.now()}`,
        renotify: true,
        requireInteraction: false,
        vibrate: [200, 100, 200],
        timestamp: Date.now(),
        url: '/',
        targetTab: 'uebersicht',
      });
      return jsonResponse({ ok: res.sent > 0, sent: res.sent, failed: res.failed, totalSubscribers: this.pushSubs.size }, 200, cors);
    }

    // ─── PRESENCE ───
    if (method === 'GET' && path === '/api/presence') {
      const nowMs = Date.now();
      const requesterRole = (url.searchParams.get('role') || '').trim();
      const isAdmin = requesterRole === 'admin' || requesterRole === 'admin2';
      return jsonResponse(
        {
          ok: true,
          serverNowMs: nowMs,
          members: this.prunePresence(nowMs),
          notifications: this.notifications.slice(0, 50),
          deletedNotificationIds: Array.from(this.deletedNotificationIds).slice(-200),
          pendingAccountsCount: this.countPendingAccounts(),
          teamStateVersion: this.teamState.version,
          ...(isAdmin ? { kasseAlerts: this.kasseAlerts.slice(0, 30), rsvpAlerts: this.rsvpAlerts.slice(0, 30) } : {}),
        },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/presence') {
      const body = await readJsonBody(request);
      const sessionId = String(body.sessionId || '').trim().slice(0, 80);
      const deviceId = String(body.deviceId || '').trim().slice(0, 80);
      const name = String(body.name || 'Gast / Mitglied').trim().slice(0, 60) || 'Gast / Mitglied';
      const role = String(body.role || 'guest').trim().slice(0, 30) || 'guest';
      const nowMs = Date.now();
      const rawDate = String(body.date || '').trim().slice(0, 20);
      const resolvedDate = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : new Date(nowMs).toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });

      if (sessionId) {
        this.activePresence.set(sessionId, { sessionId, name, role, lastSeenMs: nowMs });
        if (deviceId) this.sessionToDevice.set(sessionId, deviceId);
      }

      const isAdmin = role === 'admin' || role === 'admin2';
      let hasTodayVisitor = true;
      if (!isAdmin && deviceId) {
        hasTodayVisitor = this.visitors.has(`${deviceId}__${resolvedDate}`);
      }
      return jsonResponse(
        {
          ok: true,
          serverNowMs: nowMs,
          hasTodayVisitor,
          members: this.prunePresence(nowMs),
          notifications: this.notifications.slice(0, 50),
          deletedNotificationIds: Array.from(this.deletedNotificationIds).slice(-200),
          pendingAccountsCount: this.countPendingAccounts(),
          teamStateVersion: this.teamState.version,
          ...(isAdmin ? { kasseAlerts: this.kasseAlerts.slice(0, 30), rsvpAlerts: this.rsvpAlerts.slice(0, 30) } : {}),
        },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/presence/leave') {
      const body = await readJsonBody(request);
      const sessionId = String(body.sessionId || '').trim();
      if (sessionId) this.activePresence.delete(sessionId);
      return jsonResponse({ ok: true }, 200, cors);
    }

    // ─── TEAM STATE (with IBAN preservation) ───
    if (method === 'GET' && path === '/api/team-state') {
      const sinceVersion = Number(url.searchParams.get('sinceVersion') || 0);
      const isGuest = url.searchParams.get('guest') === '1';

      if (this.teamState.version === 0) {
        return jsonResponse({ ok: true, unchanged: true, version: 0 }, 200, cors);
      }
      if (Number.isFinite(sinceVersion) && sinceVersion > 0 && sinceVersion >= this.teamState.version) {
        return jsonResponse(
          {
            ok: true,
            unchanged: true,
            version: this.teamState.version,
            publishId: this.teamState.publishId,
            updatedAtMs: this.teamState.updatedAtMs,
            updatedByName: this.teamState.updatedByName,
          },
          200,
          cors
        );
      }

      let safeSections = this.teamState.sections;
      if (isGuest) {
        safeSections = { ...this.teamState.sections };
        if (Array.isArray(safeSections.players)) {
          safeSections.players = (safeSections.players as Array<Record<string, unknown>>).map((p) => {
            const { phone: _p, parentContact: _pc, ...rest } = p;
            return rest;
          });
        }
        if (Array.isArray(safeSections.officials)) {
          safeSections.officials = (safeSections.officials as Array<Record<string, unknown>>).map((o) => ({
            ...o,
            phone: '',
            whatsAppNumber: '',
            email: '',
            iban: '',
            paypal: '',
          }));
        }
        delete safeSections.contributions;
        delete safeSections.transactions;
      }

      return jsonResponse(
        {
          ok: true,
          unchanged: false,
          version: this.teamState.version,
          publishId: this.teamState.publishId,
          updatedAtMs: this.teamState.updatedAtMs,
          updatedByName: this.teamState.updatedByName,
          sectionUpdatedAtMs: this.teamState.sectionUpdatedAtMs,
          sections: safeSections,
        },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/team-state/publish') {
      const body = await readJsonBody(request);
      const actorRole = String(body.actorRole || 'guest').trim();
      if (actorRole === 'guest') {
        return jsonResponse({ ok: false, error: 'Gäste dürfen nicht veröffentlichen.' }, 403, cors);
      }
      const incoming = body.sections && typeof body.sections === 'object' ? (body.sections as Record<string, unknown>) : null;
      if (!incoming) {
        return jsonResponse({ ok: false, error: 'Ungültige Teamdaten.' }, 400, cors);
      }
      const nowMs = Date.now();
      const nextSections: Record<string, unknown> = { ...this.teamState.sections };
      const nextSectionTs: Record<string, number> = { ...this.teamState.sectionUpdatedAtMs };

      for (const [key, value] of Object.entries(incoming)) {
        if (!ALLOWED_TEAM_STATE_SECTIONS.has(key) || value === undefined) continue;
        if (key === 'officials' && Array.isArray(value) && Array.isArray(nextSections.officials)) {
          nextSections.officials = mergeOfficialsPreservingPayment(
            nextSections.officials as Array<Record<string, unknown>>,
            value as Array<Record<string, unknown>>
          );
        } else {
          nextSections[key] = value;
        }
        nextSectionTs[key] = nowMs;
      }

      this.teamState = {
        version: this.teamState.version + 1,
        publishId: String(body.publishId || `pub-${nowMs}`).slice(0, 80),
        updatedAtMs: nowMs,
        updatedByName: String(body.actorName || actorRole).trim().slice(0, 80) || actorRole,
        sectionUpdatedAtMs: nextSectionTs,
        sections: nextSections,
      };
      await this.state.storage.put('teamState', this.teamState);
      this.broadcast('team_state', { version: this.teamState.version, publishId: this.teamState.publishId });
      return jsonResponse({ ok: true, version: this.teamState.version, publishId: this.teamState.publishId }, 200, cors);
    }

    // ─── VISITORS ───
    if (method === 'GET' && path === '/api/visitors') {
      const list = Array.from(this.visitors.values())
        .sort((a, b) => (b.lastVisitMs || 0) - (a.lastVisitMs || 0))
        .slice(0, 500);
      return jsonResponse({ ok: true, visitors: list }, 200, cors);
    }

    if (method === 'POST' && path === '/api/visitors/track') {
      const body = await readJsonBody(request);
      const nowMs = Date.now();
      const deviceId = String(body.deviceId || `dev-${nowMs}`).trim().slice(0, 80);
      const rawDate = String(body.date || '').trim().slice(0, 20);
      const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
        ? rawDate
        : new Date(nowMs).toLocaleDateString('en-CA', { timeZone: 'Europe/Berlin' });
      const key = `${deviceId}__${date}`;
      const uaInfo = parseUserAgentPlatformBrowser(request.headers.get('User-Agent') || '');
      const existing = this.visitors.get(key);
      const record: VisitorRecord = {
        ...(existing || {}),
        id: key,
        deviceId,
        displayName: String(body.displayName || existing?.displayName || 'Gast').trim().slice(0, 80),
        role: String(body.role || existing?.role || 'guest').trim().slice(0, 30),
        accountType: body.accountType ? String(body.accountType).slice(0, 30) : existing?.accountType,
        deviceSummary: String(body.deviceSummary || existing?.deviceSummary || `${uaInfo.platform} · ${uaInfo.browser}`).slice(0, 120),
        platform: String(body.platform || existing?.platform || uaInfo.platform).slice(0, 40),
        browser: String(body.browser || existing?.browser || uaInfo.browser).slice(0, 40),
        timezone: String(body.timezone || existing?.timezone || 'Europe/Berlin').slice(0, 50),
        language: String(body.language || existing?.language || 'de-DE').slice(0, 20),
        date,
        firstVisitMs: existing?.firstVisitMs || nowMs,
        lastVisitMs: nowMs,
        visitCount: (existing?.visitCount || 0) + (body.incrementVisit === false ? 0 : 1),
        visitTimes: [...(existing?.visitTimes || []), nowMs].slice(-30),
      };
      if (!isAdminVisitorEntry(record)) {
        this.visitors.set(key, record);
        await this.saveVisitors();
      }
      return jsonResponse({ ok: true, visitor: record }, 200, cors);
    }

    // ─── ACCOUNTS ───
    if (method === 'GET' && path === '/api/accounts') {
      return jsonResponse(
        {
          ok: true,
          serverNowMs: Date.now(),
          accounts: Array.from(this.accounts.values()).sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)),
          deletedIds: Array.from(this.deletedAccountIds).slice(-200),
        },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/accounts/register') {
      const body = await readJsonBody(request);
      const username = String(body.username || '').trim().slice(0, 50);
      const displayName = String(body.displayName || '').trim().slice(0, 80);
      const rawType = String(body.accountType || '').toLowerCase();
      const accountType: MemberAccountRecord['accountType'] =
        rawType === 'eltern' || rawType === 'trainer' || rawType === 'kasse' ? rawType : 'spieler';
      const passwordHash = String(body.passwordHash || '').trim().slice(0, 140);
      const plainPassword = typeof body.plainPassword === 'string' ? body.plainPassword.trim().slice(0, 80) : '';
      const linkedPlayerId = body.linkedPlayerId ? String(body.linkedPlayerId).trim().slice(0, 80) : undefined;
      const linkedPlayerName = body.linkedPlayerName ? String(body.linkedPlayerName).trim().slice(0, 80) : undefined;

      if (username.length < 3 || !displayName || !passwordHash) {
        return jsonResponse({ ok: false, error: 'Bitte Benutzername (mind. 3 Zeichen), Name und Passwort angeben.' }, 400, cors);
      }

      const reserved = ['admin', 'nihat', 'n.gökler', 'n.goekler', 'kasse', 'kassenwart', 'trainer', 'gast', 'mitglied'];
      const lowerUser = username.toLowerCase();
      if (reserved.includes(lowerUser)) {
        return jsonResponse({ ok: false, error: 'Dieser Benutzername ist reserviert. Bitte wähle einen persönlichen Namen.' }, 409, cors);
      }

      let existingAcc: MemberAccountRecord | undefined;
      for (const acc of this.accounts.values()) {
        if (acc.username.trim().toLowerCase() === lowerUser) {
          existingAcc = acc;
          break;
        }
      }
      if (existingAcc && existingAcc.status === 'approved') {
        return jsonResponse({ ok: false, error: 'Dieser Benutzername existiert bereits.' }, 409, cors);
      }

      const nowMs = Date.now();
      const id = existingAcc && existingAcc.status === 'pending'
        ? existingAcc.id
        : `acc-${nowMs}-${Math.random().toString(36).slice(2, 7)}`;
      const created: MemberAccountRecord = {
        id,
        username,
        displayName,
        accountType,
        linkedPlayerId,
        linkedPlayerName,
        passwordHash,
        status: 'pending',
        createdAtMs: nowMs,
        loginCount: existingAcc?.loginCount || 0,
      };
      this.deletedAccountIds.delete(id);
      this.accounts.set(id, created);
      if (plainPassword.length >= 4) {
        this.memberSecrets.set(id, { accountId: id, username, plainPassword, updatedAtMs: nowMs, changedByMember: false });
      }
      await this.saveAccounts();
      this.broadcast('accounts', { reason: 'register', pendingCount: this.countPendingAccounts() });
      this.state.waitUntil(this.dispatchPushForAdminLoginRequest(created));

      return jsonResponse(
        {
          ok: true,
          account: created,
          accounts: Array.from(this.accounts.values()),
          cloudForwarded: false,
          requestId: String(body.requestId || `req-${nowMs}`),
        },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/accounts/change-password') {
      const body = await readJsonBody(request);
      const accountId = String(body.accountId || '').trim();
      const username = String(body.username || '').trim().toLowerCase();
      const newHash = String(body.newPasswordHash || body.passwordHash || '').trim();
      const plainPassword = typeof body.plainPassword === 'string' ? body.plainPassword.trim().slice(0, 80) : '';
      let target = accountId ? this.accounts.get(accountId) : undefined;
      if (!target && username) {
        for (const a of this.accounts.values()) {
          if (a.username.toLowerCase() === username) {
            target = a;
            break;
          }
        }
      }
      if (target && newHash) {
        target.passwordHash = newHash;
        if (plainPassword.length >= 4) {
          this.memberSecrets.set(target.id, {
            accountId: target.id,
            username: target.username,
            plainPassword,
            updatedAtMs: Date.now(),
            changedByMember: Boolean(body.changedByMember),
          });
        }
        await this.saveAccounts();
        this.broadcast('accounts', { reason: 'password_change' });
      }
      return jsonResponse({ ok: true, account: target || null }, 200, cors);
    }

    if (method === 'GET' && path === '/api/accounts/secrets') {
      const out: Record<string, MemberSecretRecord> = {};
      for (const [k, v] of this.memberSecrets.entries()) out[k] = v;
      return jsonResponse({ ok: true, secrets: out }, 200, cors);
    }

    if (method === 'POST' && path === '/api/accounts/secrets') {
      const body = await readJsonBody(request);
      const secretsObj = body.secrets && typeof body.secrets === 'object' ? (body.secrets as Record<string, MemberSecretRecord>) : null;
      if (secretsObj) {
        for (const [k, v] of Object.entries(secretsObj)) {
          if (v?.accountId && v?.plainPassword) {
            const ex = this.memberSecrets.get(k);
            if (!ex || (v.updatedAtMs || 0) >= (ex.updatedAtMs || 0)) {
              this.memberSecrets.set(k, v);
            }
          }
        }
        await this.saveAccounts();
      }
      return jsonResponse({ ok: true }, 200, cors);
    }

    if (method === 'POST' && path === '/api/accounts/sync') {
      const body = await readJsonBody(request);
      const incoming = Array.isArray(body.accounts) ? (body.accounts as MemberAccountRecord[]) : [];
      const delIds = Array.isArray(body.deletedIds) ? (body.deletedIds as string[]) : [];
      for (const id of delIds) {
        if (id) {
          this.deletedAccountIds.add(id);
          this.accounts.delete(id);
        }
      }
      for (const acc of incoming) {
        if (!acc?.id || this.deletedAccountIds.has(acc.id)) continue;
        const ex = this.accounts.get(acc.id);
        if (!ex) {
          this.accounts.set(acc.id, acc);
        } else {
          this.accounts.set(acc.id, {
            ...ex,
            ...acc,
            status: acc.status === 'approved' || ex.status === 'approved' ? (acc.approvedAtMs && acc.approvedAtMs >= (ex.approvedAtMs || 0) ? acc.status : ex.status) : acc.status,
            loginCount: Math.max(Number(ex.loginCount || 0), Number(acc.loginCount || 0)),
          });
        }
      }
      await this.saveAccounts();
      this.broadcast('accounts', { reason: 'sync', pendingCount: this.countPendingAccounts() });
      return jsonResponse(
        {
          ok: true,
          accounts: Array.from(this.accounts.values()),
          deletedIds: Array.from(this.deletedAccountIds).slice(-200),
        },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/accounts/login-hit') {
      const body = await readJsonBody(request);
      const accountId = String(body.accountId || '').trim();
      const target = accountId ? this.accounts.get(accountId) : undefined;
      if (target) {
        target.loginCount = (target.loginCount || 0) + 1;
        target.lastLoginAtMs = Date.now();
        await this.saveAccounts();
      }
      return jsonResponse({ ok: true, accounts: Array.from(this.accounts.values()) }, 200, cors);
    }

    // ─── NOTIFICATIONS & REMINDERS ───
    if (method === 'GET' && path === '/api/notifications') {
      return jsonResponse(
        {
          ok: true,
          serverNowMs: Date.now(),
          notifications: this.notifications.slice(0, 50),
          deletedNotificationIds: Array.from(this.deletedNotificationIds).slice(-200),
        },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/notifications') {
      const body = await readJsonBody(request);
      const id = String(body.id || `ann-${Date.now()}`).trim().slice(0, 80);
      const title = String(body.title || '').trim().slice(0, 160);
      const content = String(body.content || '').trim().slice(0, 2000);
      if (!title || !content) {
        return jsonResponse({ ok: false, error: 'Titel und Nachricht erforderlich.' }, 400, cors);
      }
      const entry: PushAnnouncementRecord = {
        id,
        title,
        content,
        date: String(body.date || new Date().toLocaleDateString('de-DE')).slice(0, 40),
        author: String(body.author || 'Trainerteam').slice(0, 80),
        badge: String(body.badge || 'Wichtig').slice(0, 30),
        isPushNotification: body.isPushNotification !== false,
        targetType: (body.targetType as PushAnnouncementRecord['targetType']) || 'all',
        targetGroup: body.targetGroup as PushAnnouncementRecord['targetGroup'],
        targetPersonName: body.targetPersonName ? String(body.targetPersonName).slice(0, 80) : undefined,
        targetPersonId: body.targetPersonId ? String(body.targetPersonId).slice(0, 80) : undefined,
        targetLabel: body.targetLabel ? String(body.targetLabel).slice(0, 100) : 'Alle im Team',
        targetTab: body.targetTab ? String(body.targetTab).slice(0, 40) : undefined,
        targetInfoSection: body.targetInfoSection ? String(body.targetInfoSection).slice(0, 30) : undefined,
        targetPollId: body.targetPollId ? String(body.targetPollId).slice(0, 80) : undefined,
        targetEventId: body.targetEventId ? String(body.targetEventId).slice(0, 80) : undefined,
        actionLabel: body.actionLabel ? String(body.actionLabel).slice(0, 80) : undefined,
        createdAtMs: Number(body.createdAtMs) || Date.now(),
        updatedAtMs: typeof body.updatedAtMs === 'number' ? body.updatedAtMs : undefined,
      };
      this.deletedNotificationIds.delete(id);
      const idx = this.notifications.findIndex((n) => n.id === id);
      if (idx >= 0) this.notifications[idx] = entry;
      else this.notifications.unshift(entry);
      if (this.notifications.length > 60) this.notifications.length = 60;
      await this.saveNotifications();
      this.broadcast('notifications', { id: entry.id });
      const stats = await Promise.race([
        this.dispatchPushForAnnouncement(entry),
        new Promise<{ sent: number; failed: number }>((resolve) =>
          setTimeout(() => resolve({ sent: 0, failed: 0 }), 3500)
        ),
      ]);
      return jsonResponse(
        { ok: true, notification: entry, webPush: { sent: stats.sent, failed: stats.failed, totalSubscribers: this.pushSubs.size } },
        200,
        cors
      );
    }

    if (method === 'POST' && path === '/api/notifications/delete') {
      const body = await readJsonBody(request);
      const id = String(body.id || '').trim().slice(0, 80);
      if (id) {
        this.deletedNotificationIds.add(id);
        this.notifications = this.notifications.filter((n) => n.id !== id);
        await this.saveNotifications();
      }
      return jsonResponse({ ok: true }, 200, cors);
    }

    if (method === 'POST' && (path === '/api/reminders/sync-events' || path === '/api/reminders/sync-kasse')) {
      return jsonResponse({ ok: true }, 200, cors);
    }

    // ─── ADMIN ALERTS ───
    if (method === 'GET' && path === '/api/admin/kasse-alerts') {
      const role = (url.searchParams.get('role') || '').trim();
      if (role !== 'admin' && role !== 'admin2') return jsonResponse({ ok: true, alerts: [] }, 200, cors);
      return jsonResponse({ ok: true, serverNowMs: Date.now(), alerts: this.kasseAlerts.slice(0, 30) }, 200, cors);
    }
    if (method === 'POST' && path === '/api/admin/kasse-alerts') {
      const body = await readJsonBody(request);
      const id = String(body.id || `ka_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      if (!this.ackedKasseAlertIds.has(id) && !this.kasseAlerts.some((a) => a.id === id)) {
        this.kasseAlerts.unshift({ ...body, id, status: 'pending', createdAtMs: Number(body.createdAtMs) || Date.now() });
        if (this.kasseAlerts.length > 40) this.kasseAlerts.length = 40;
        await this.state.storage.put('kasseAlerts', this.kasseAlerts);
        this.broadcast('kasse_alert', { id });
      }
      return jsonResponse({ ok: true, id }, 200, cors);
    }
    if (method === 'POST' && path === '/api/admin/kasse-alerts/ack') {
      const body = await readJsonBody(request);
      if (body.all) {
        for (const a of this.kasseAlerts) this.ackedKasseAlertIds.add(a.id);
        this.kasseAlerts = [];
      } else if (body.id) {
        const id = String(body.id);
        this.ackedKasseAlertIds.add(id);
        this.kasseAlerts = this.kasseAlerts.filter((a) => a.id !== id);
      }
      await Promise.all([
        this.state.storage.put('kasseAlerts', this.kasseAlerts),
        this.state.storage.put('ackedKasseAlertIds', Array.from(this.ackedKasseAlertIds).slice(-200)),
      ]);
      return jsonResponse({ ok: true }, 200, cors);
    }

    if (method === 'GET' && path === '/api/admin/rsvp-alerts') {
      const role = (url.searchParams.get('role') || '').trim();
      if (role !== 'admin' && role !== 'admin2') return jsonResponse({ ok: true, alerts: [] }, 200, cors);
      return jsonResponse({ ok: true, serverNowMs: Date.now(), alerts: this.rsvpAlerts.slice(0, 30) }, 200, cors);
    }
    if (method === 'POST' && path === '/api/admin/rsvp-alerts') {
      const body = await readJsonBody(request);
      const id = String(body.id || `ra_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      if (!this.ackedRsvpAlertIds.has(id) && !this.rsvpAlerts.some((a) => a.id === id)) {
        this.rsvpAlerts.unshift({ ...body, id, status: 'pending', createdAtMs: Number(body.createdAtMs) || Date.now() });
        if (this.rsvpAlerts.length > 40) this.rsvpAlerts.length = 40;
        await this.state.storage.put('rsvpAlerts', this.rsvpAlerts);
        this.broadcast('rsvp_alert', { id });
      }
      return jsonResponse({ ok: true, id }, 200, cors);
    }
    if (method === 'POST' && path === '/api/admin/rsvp-alerts/ack') {
      const body = await readJsonBody(request);
      if (body.all) {
        for (const a of this.rsvpAlerts) this.ackedRsvpAlertIds.add(a.id);
        this.rsvpAlerts = [];
      } else if (body.id) {
        const id = String(body.id);
        this.ackedRsvpAlertIds.add(id);
        this.rsvpAlerts = this.rsvpAlerts.filter((a) => a.id !== id);
      }
      await Promise.all([
        this.state.storage.put('rsvpAlerts', this.rsvpAlerts),
        this.state.storage.put('ackedRsvpAlertIds', Array.from(this.ackedRsvpAlertIds).slice(-200)),
      ]);
      return jsonResponse({ ok: true }, 200, cors);
    }

    // ─── REVISIONS ───
    if (method === 'GET' && path === '/api/revisions') {
      const role = (url.searchParams.get('role') || '').trim();
      if (role !== 'admin' && role !== 'admin2') return jsonResponse({ ok: true, revisions: [] }, 200, cors);
      return jsonResponse({ ok: true, serverNowMs: Date.now(), revisions: this.revisions.slice(0, 35) }, 200, cors);
    }
    if (method === 'POST' && path === '/api/revisions/create') {
      const body = await readJsonBody(request);
      const actorRole = String(body.actorRole || 'guest').trim();
      if (actorRole === 'guest') return jsonResponse({ ok: false, error: 'Gäste dürfen keine Revisionen anlegen.' }, 403, cors);
      const rev = body.revision as Record<string, unknown> | undefined;
      if (!rev || typeof rev.id !== 'string' || !rev.snapshot) {
        return jsonResponse({ ok: false, error: 'Ungültige Revisionsdaten.' }, 400, cors);
      }
      const cleanId = rev.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
      const idx = this.revisions.findIndex((r) => r.id === cleanId);
      const entry = { ...rev, id: cleanId };
      if (idx >= 0) this.revisions[idx] = entry;
      else this.revisions.unshift(entry);
      this.revisions.sort((a, b) => Number(b.savedAtMs || 0) - Number(a.savedAtMs || 0));
      if (this.revisions.length > 35) this.revisions.length = 35;
      await this.state.storage.put('revisions', this.revisions);
      this.broadcast('revisions', { id: cleanId });
      return jsonResponse({ ok: true, revisions: this.revisions.slice(0, 35) }, 200, cors);
    }
    if (method === 'POST' && path === '/api/revisions/delete') {
      const body = await readJsonBody(request);
      const actorRole = String(body.actorRole || '').trim();
      if (actorRole !== 'admin' && actorRole !== 'admin2') {
        return jsonResponse({ ok: false, error: 'Nur Admin darf Revisionen löschen.' }, 403, cors);
      }
      const id = String(body.id || '').trim();
      if (id) {
        this.revisions = this.revisions.filter((r) => r.id !== id);
        await this.state.storage.put('revisions', this.revisions);
      }
      return jsonResponse({ ok: true, revisions: this.revisions.slice(0, 35) }, 200, cors);
    }

    // ─── FUSSBALL.DE LIVE SYNC ───
    if (method === 'GET' && path === '/api/fussballde-sync') {
      const force = url.searchParams.get('force') === '1' || url.searchParams.get('force') === 'true';
      const nowMs = Date.now();
      if (!force && this.fussballCache && nowMs - this.fussballCache.cachedAtMs < 2 * 60 * 1000) {
        return jsonResponse({ ...this.fussballCache.payload, cached: true }, 200, cors);
      }
      try {
        const payload = await fetchFussballDePayload();
        this.fussballCache = { cachedAtMs: nowMs, payload };
        return jsonResponse(payload, 200, cors);
      } catch (err) {
        if (this.fussballCache) {
          return jsonResponse({ ...this.fussballCache.payload, cached: true, stale: true }, 200, cors);
        }
        return jsonResponse(
          { ok: false, error: err instanceof Error ? err.message : 'fussball.de nicht erreichbar' },
          502,
          cors
        );
      }
    }

    return jsonResponse({ ok: false, error: `Unknown API route: ${path}` }, 404, cors);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const id = env.TEAM_HUB.idFromName('tgh04-c1-main');
      const stub = env.TEAM_HUB.get(id);
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
