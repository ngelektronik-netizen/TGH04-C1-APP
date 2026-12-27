import { MemberAccountType, UserRole } from '../types/football';
import {
  apiUrl,
  hasExplicitApiBaseUrl,
  isJsonApiResponse,
  isLikelyStaticHostWithoutBackend,
  markApiRelayUnavailable,
} from './apiBase';

export interface WebPushContextInfo {
  role: UserRole | string;
  username: string;
  accountId?: string;
  accountType?: MemberAccountType | string;
  linkedPlayerId?: string;
  deviceId?: string;
  onSubscriptionReady?: (backup: WebPushSubscriptionBackup) => void;
}

export interface WebPushSubscriptionBackup {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  vapidPublicKey: string;
  platform: string;
}

export interface PushDeviceSummary {
  id: string;
  username: string;
  role: string;
  platform: string;
  updatedAtMs: number;
}

export type PushSupportState =
  | 'ready'
  | 'needs-ios-homescreen'
  | 'in-app-browser'
  | 'unsupported'
  | 'denied'
  | 'granted-unsubscribed'
  | 'subscribed';

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function doesSubscriptionMatchVapidKey(
  sub: PushSubscription,
  serverPublicKey: string
): boolean {
  try {
    const rawKey = sub.options?.applicationServerKey;
    if (!rawKey) return true;
    const subBytes = new Uint8Array(rawKey);
    const serverBytes = urlBase64ToUint8Array(serverPublicKey);
    return uint8ArraysEqual(subBytes, serverBytes);
  } catch {
    return true;
  }
}

async function computeStableSubId(endpoint: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 24);
      return `psub_${hex}`;
    }
  } catch {
    // Fallback below
  }
  let hash = 2166136261;
  for (let i = 0; i < endpoint.length; i++) {
    hash ^= endpoint.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `psub_${(hash >>> 0).toString(36)}_${endpoint.length}`;
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  try {
    const ua = navigator.userAgent || '';
    return (
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  } catch {
    return false;
  }
}

export function isIosNonSafariBrowser(): boolean {
  if (typeof navigator === 'undefined' || !isIosDevice()) return false;
  try {
    const ua = navigator.userAgent || '';
    return /CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo/i.test(ua);
  } catch {
    return false;
  }
}

export function isInAppBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  try {
    const ua = navigator.userAgent || '';
    return /WhatsApp|FBAN|FBAV|Instagram|Line\/|MicroMessenger|Snapchat|TikTok|GSA\/|Telegram|LinkedInApp|Twitter|Slack|Discord|; wv\)/i.test(
      ua
    );
  } catch {
    return false;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const mediaStandalone =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)').matches
        : false;
    return (
      mediaStandalone ||
      Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
    );
  } catch {
    return false;
  }
}

export function isEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  try {
    const ua = navigator.userAgent || '';
    return (
      /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua) ||
      isIosDevice()
    );
  } catch {
    return false;
  }
}

export function detectCompactPlatform(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent || '';
  if (/iphone/i.test(ua)) return 'iPhone';
  if (/ipad/i.test(ua)) return 'iPad';
  if (/android/i.test(ua)) return 'Android';
  if (/windows/i.test(ua)) return 'Windows';
  if (/macintosh|mac os/i.test(ua)) return 'Mac';
  return 'Browser';
}

function withPromiseTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  timeoutErrorMessage: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      reject(new Error(timeoutErrorMessage));
    }, timeoutMs);

    promise.then(
      (val) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = 7000
): Promise<Response> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(input, {
      ...init,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function requestNotificationPermissionSafe(
  timeoutMs = 20000
): Promise<NotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'denied';
  }
  if (Notification.permission !== 'default') {
    return Notification.permission;
  }

  const reqPromise = new Promise<NotificationPermission>((resolve, reject) => {
    try {
      const maybePromise = Notification.requestPermission((legacyResult) => {
        resolve(legacyResult);
      });
      if (maybePromise && typeof maybePromise.then === 'function') {
        maybePromise.then(resolve, reject);
      }
    } catch (err) {
      reject(err);
    }
  });

  return withPromiseTimeout(
    reqPromise,
    timeoutMs,
    'Das Browser-Popup für Benachrichtigungen hat nicht geantwortet. Bitte oben auf das Schloss-Symbol neben der Adresse tippen und Benachrichtigungen „Erlauben“.'
  );
}

export function getWebPushBrowserSupport(): {
  supported: boolean;
  needsIosHomescreen: boolean;
  inAppBrowser: boolean;
  iosNonSafari: boolean;
  permission: NotificationPermission | 'unsupported';
} {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      supported: false,
      needsIosHomescreen: false,
      inAppBrowser: false,
      iosNonSafari: false,
      permission: 'unsupported',
    };
  }
  try {
    const ios = isIosDevice();
    const standalone = isStandalonePwa();
    const inApp = isInAppBrowser();
    const iosNonSafari = isIosNonSafariBrowser();

    if (inApp) {
      return {
        supported: false,
        needsIosHomescreen: false,
        inAppBrowser: true,
        iosNonSafari,
        permission: 'unsupported',
      };
    }

    if (ios && !standalone) {
      return {
        supported: false,
        needsIosHomescreen: true,
        inAppBrowser: false,
        iosNonSafari,
        permission: 'Notification' in window ? Notification.permission : 'unsupported',
      };
    }

    const hasNotification = 'Notification' in window;
    const hasSw = 'serviceWorker' in navigator;
    const hasPush = 'PushManager' in window;
    return {
      supported: hasNotification && hasSw && hasPush,
      needsIosHomescreen: false,
      inAppBrowser: false,
      iosNonSafari,
      permission: hasNotification ? Notification.permission : 'unsupported',
    };
  } catch {
    return {
      supported: false,
      needsIosHomescreen: false,
      inAppBrowser: false,
      iosNonSafari: false,
      permission: 'unsupported',
    };
  }
}

let cachedVapidPublicKey: string | null = null;

async function fetchVapidPublicKeyDetailed(forceRefresh = false): Promise<{
  publicKey: string | null;
  reason?: 'backend-missing' | 'network-error';
}> {
  if (cachedVapidPublicKey && !forceRefresh) {
    return { publicKey: cachedVapidPublicKey };
  }
  try {
    const res = await fetchWithTimeout(
      apiUrl('/api/push/vapid-public-key'),
      { cache: 'no-store' },
      6000
    );
    if (!isJsonApiResponse(res) || (res.status === 404 && !hasExplicitApiBaseUrl())) {
      markApiRelayUnavailable();
      return { publicKey: null, reason: 'backend-missing' };
    }
    if (!res.ok) {
      return { publicKey: null, reason: res.status === 404 ? 'backend-missing' : 'network-error' };
    }
    const data = (await res.json()) as { ok?: boolean; publicKey?: string };
    if (data?.ok && data.publicKey) {
      cachedVapidPublicKey = data.publicKey;
      return { publicKey: data.publicKey };
    }
    return { publicKey: null, reason: 'network-error' };
  } catch {
    if (isLikelyStaticHostWithoutBackend()) {
      markApiRelayUnavailable();
      return { publicKey: null, reason: 'backend-missing' };
    }
    return { publicKey: null, reason: 'network-error' };
  }
}

export async function fetchVapidPublicKey(forceRefresh = false): Promise<string | null> {
  const result = await fetchVapidPublicKeyDetailed(forceRefresh);
  return result.publicKey;
}

export async function fetchPushStatus(): Promise<{
  totalSubscribers: number;
  devices: PushDeviceSummary[];
}> {
  try {
    const res = await fetchWithTimeout(apiUrl('/api/push/status'), { cache: 'no-store' }, 5000);
    if (!res.ok || !isJsonApiResponse(res)) {
      if (!isJsonApiResponse(res)) markApiRelayUnavailable();
      return { totalSubscribers: 0, devices: [] };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      totalSubscribers?: number;
      devices?: PushDeviceSummary[];
    };
    if (data?.ok) {
      return {
        totalSubscribers: Number(data.totalSubscribers || 0),
        devices: Array.isArray(data.devices) ? data.devices : [],
      };
    }
  } catch {
    // Ignore offline error or timeout
  }
  return { totalSubscribers: 0, devices: [] };
}

async function waitForActiveServiceWorker(
  reg: ServiceWorkerRegistration
): Promise<ServiceWorkerRegistration> {
  if (reg.active) return reg;

  if (reg.waiting) {
    try {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      // Ignore postMessage failure
    }
  }

  const worker = reg.installing || reg.waiting;
  if (!worker) {
    try {
      const readyReg = await withPromiseTimeout(
        navigator.serviceWorker.ready,
        3500,
        'sw-ready-timeout'
      );
      return readyReg || reg;
    } catch {
      return reg;
    }
  }

  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      worker.removeEventListener('statechange', onState);
      resolve();
    };
    const onState = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        done();
      }
    };
    if (worker.state === 'activated' || worker.state === 'redundant') {
      resolve();
      return;
    }
    worker.addEventListener('statechange', onState);
    setTimeout(done, 4500);
  });

  if (reg.active) return reg;
  try {
    const readyReg = await withPromiseTimeout(
      navigator.serviceWorker.ready,
      2000,
      'sw-post-wait-timeout'
    );
    return readyReg || reg;
  } catch {
    return reg;
  }
}

let inFlightRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export async function getActivePushRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (inFlightRegistrationPromise) {
    return inFlightRegistrationPromise;
  }

  inFlightRegistrationPromise = (async () => {
    try {
      const existing = await withPromiseTimeout(
        navigator.serviceWorker.getRegistration('/'),
        3000,
        'sw-get-registration-timeout'
      ).catch(() => undefined);

      const existingUrl =
        existing?.active?.scriptURL ||
        existing?.waiting?.scriptURL ||
        existing?.installing?.scriptURL ||
        '';

      if (existing && existingUrl.includes('/push-sw.js')) {
        return await waitForActiveServiceWorker(existing);
      }

      const reg = await withPromiseTimeout(
        navigator.serviceWorker.register('/push-sw.js', { scope: '/' }),
        6000,
        'sw-register-timeout'
      );
      return await waitForActiveServiceWorker(reg);
    } catch {
      try {
        // Guarded fallback: NEVER await navigator.serviceWorker.ready without a strict timeout
        const fallbackReg = await withPromiseTimeout(
          navigator.serviceWorker.getRegistration('/'),
          2000,
          'sw-fallback-get-timeout'
        );
        if (fallbackReg) {
          return await waitForActiveServiceWorker(fallbackReg);
        }
        return null;
      } catch {
        return null;
      }
    } finally {
      inFlightRegistrationPromise = null;
    }
  })();

  return inFlightRegistrationPromise;
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  try {
    const reg = await getActivePushRegistration();
    if (!reg || !('pushManager' in reg)) return null;
    return await withPromiseTimeout(
      reg.pushManager.getSubscription(),
      4000,
      'push-get-sub-timeout'
    );
  } catch {
    return null;
  }
}

export async function syncSubscriptionToServer(
  subscription: PushSubscription,
  ctx: WebPushContextInfo,
  vapidPublicKey?: string
): Promise<boolean> {
  try {
    const jsonSub = subscription.toJSON();
    if (!jsonSub?.endpoint || !jsonSub?.keys?.p256dh || !jsonSub?.keys?.auth) return false;
    const platform = detectCompactPlatform();
    const res = await fetchWithTimeout(
      apiUrl('/api/push/subscribe'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subscription: {
            endpoint: jsonSub.endpoint,
            keys: {
              p256dh: jsonSub.keys.p256dh,
              auth: jsonSub.keys.auth,
            },
          },
          role: ctx.role || 'guest',
          username: ctx.username || 'Gast',
          accountId: ctx.accountId,
          accountType: ctx.accountType,
          linkedPlayerId: ctx.linkedPlayerId,
          deviceId: ctx.deviceId,
          platform,
        }),
      },
      7000
    );

    if (res.ok && ctx.onSubscriptionReady) {
      const pubKey = vapidPublicKey || cachedVapidPublicKey || '';
      const subId = await computeStableSubId(jsonSub.endpoint);
      ctx.onSubscriptionReady({
        id: subId,
        endpoint: jsonSub.endpoint,
        p256dh: jsonSub.keys.p256dh,
        auth: jsonSub.keys.auth,
        vapidPublicKey: pubKey,
        platform,
      });
    }
    return res.ok;
  } catch {
    return false;
  }
}

export async function subscribeDeviceToWebPush(ctx: WebPushContextInfo): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  subscribed: boolean;
  needsIosHomescreen?: boolean;
  inAppBrowser?: boolean;
  error?: string;
}> {
  const support = getWebPushBrowserSupport();
  if (support.inAppBrowser) {
    return {
      ok: false,
      permission: 'unsupported',
      subscribed: false,
      inAppBrowser: true,
      error:
        'App wurde im WhatsApp/In-App-Browser geöffnet. Bitte Link über das Menü in Safari (iPhone) oder Chrome (Android) öffnen!',
    };
  }
  if (!support.supported) {
    return {
      ok: false,
      permission: support.permission,
      subscribed: false,
      needsIosHomescreen: support.needsIosHomescreen,
      error: support.needsIosHomescreen
        ? 'Auf dem iPhone zuerst in Safari über Teilen → "Zum Home-Bildschirm" speichern und von dort öffnen.'
        : 'Dieser Browser unterstützt keine Hintergrund-Push-Nachrichten. Bitte Chrome oder Safari nutzen.',
    };
  }

  if (isEmbeddedIframe() && Notification.permission !== 'granted') {
    return {
      ok: false,
      permission: Notification.permission,
      subscribed: false,
      error:
        'In dieser eingebetteten Vorschau ist Push blockiert. Bitte den App-Link direkt im Browser (Chrome/Safari) öffnen.',
    };
  }

  let permission: NotificationPermission = Notification.permission;
  if (permission === 'default') {
    try {
      permission = await requestNotificationPermissionSafe(20000);
    } catch (err) {
      return {
        ok: false,
        permission: Notification.permission,
        subscribed: false,
        error:
          err instanceof Error
            ? err.message
            : 'Push-Berechtigung konnte hier nicht angefordert werden. Bitte direkt in Chrome oder Safari öffnen.',
      };
    }
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      subscribed: false,
      error:
        'Benachrichtigungen wurden abgelehnt oder noch nicht bestätigt. Bitte in den Browser-/Handy-Einstellungen für diese Seite erlauben.',
    };
  }

  const keyResult = await fetchVapidPublicKeyDetailed(true);
  const publicKey = keyResult.publicKey;
  if (!publicKey) {
    return {
      ok: false,
      permission,
      subscribed: false,
      error:
        keyResult.reason === 'backend-missing'
          ? 'Auf dieser Hosting-Adresse (z. B. Cloudflare Pages ohne eigenen Node-Server) wurde kein Push-Server gefunden. Bitte VITE_API_BASE_URL auf den laufenden Backend-Server setzen oder den veröffentlichten App-Server-Link nutzen.'
          : 'Push-Server-Schlüssel konnte nicht geladen werden. Bitte Internetverbindung prüfen und erneut tippen.',
    };
  }

  const reg = await getActivePushRegistration();
  if (!reg || !('pushManager' in reg) || !reg.active) {
    return {
      ok: false,
      permission,
      subscribed: false,
      error:
        'Push-Dienst (Service Worker) konnte in diesem Browser nicht gestartet werden. Bitte Seite kurz neu laden oder direkt in Chrome/Safari öffnen.',
    };
  }

  try {
    let sub = await withPromiseTimeout(
      reg.pushManager.getSubscription(),
      4000,
      'Vorhandenes Push-Abo konnte nicht geprüft werden.'
    );
    if (sub && !doesSubscriptionMatchVapidKey(sub, publicKey)) {
      await withPromiseTimeout(sub.unsubscribe(), 3000, 'unsubscribe-timeout').catch(() => false);
      sub = null;
    }
    if (!sub) {
      const appServerKey = urlBase64ToUint8Array(publicKey);
      sub = await withPromiseTimeout(
        reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey as unknown as BufferSource,
        }),
        9000,
        'Der Push-Dienst deines Handys antwortet nicht (z. B. Brave-Browser, Werbeblocker/VPN oder fehlende Google-Push-Dienste). Bitte in Chrome (Android) oder Safari → Home-Bildschirm (iPhone) öffnen.'
      );
    }
    const saved = await syncSubscriptionToServer(sub, ctx, publicKey);
    return {
      ok: saved,
      permission,
      subscribed: saved,
      error: saved
        ? undefined
        : 'Push-Abo konnte nicht am Server gespeichert werden. Bitte kurz erneut versuchen.',
    };
  } catch (err) {
    return {
      ok: false,
      permission,
      subscribed: false,
      error: err instanceof Error ? err.message : 'Push-Aktivierung fehlgeschlagen.',
    };
  }
}

export async function ensureExistingWebPushSynced(ctx: WebPushContextInfo): Promise<boolean> {
  const support = getWebPushBrowserSupport();
  if (!support.supported || support.permission !== 'granted') return false;

  const publicKey = await fetchVapidPublicKey();
  const reg = await getActivePushRegistration();
  if (!reg || !('pushManager' in reg) || !reg.active) return false;

  try {
    let sub = await withPromiseTimeout(
      reg.pushManager.getSubscription(),
      4000,
      'auto-sync-get-sub-timeout'
    );
    if (sub && publicKey && !doesSubscriptionMatchVapidKey(sub, publicKey)) {
      await withPromiseTimeout(sub.unsubscribe(), 3000, 'auto-sync-unsub-timeout').catch(() => false);
      sub = null;
    }
    if (sub) {
      return await syncSubscriptionToServer(sub, ctx, publicKey || undefined);
    }
    if (publicKey) {
      const appServerKey = urlBase64ToUint8Array(publicKey);
      const createdSub = await withPromiseTimeout(
        reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey as unknown as BufferSource,
        }),
        9000,
        'auto-sync-subscribe-timeout'
      );
      return await syncSubscriptionToServer(createdSub, ctx, publicKey);
    }
  } catch {
    // Silent auto-resync failure
  }
  return false;
}

export async function unsubscribeDeviceFromWebPush(deviceId?: string): Promise<boolean> {
  try {
    const sub = await getCurrentPushSubscription();
    const endpoint = sub?.endpoint;
    if (sub) {
      await withPromiseTimeout(sub.unsubscribe(), 3000, 'unsub-timeout').catch(() => false);
    }
    if (endpoint || deviceId) {
      await fetchWithTimeout(
        apiUrl('/api/push/unsubscribe'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint, deviceId }),
        },
        5000
      );
    }
    return true;
  } catch {
    return false;
  }
}

export async function sendTestWebPush(options?: {
  sendToAll?: boolean;
  actorRole?: string;
  actorName?: string;
}): Promise<{ ok: boolean; sent: number; failed: number; totalSubscribers: number; error?: string }> {
  try {
    const sub = await getCurrentPushSubscription();
    const res = await fetchWithTimeout(
      apiUrl('/api/push/test'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: sub?.endpoint,
          sendToAll: Boolean(options?.sendToAll),
          actorRole: options?.actorRole || 'guest',
          actorName: options?.actorName || 'Team-App',
        }),
      },
      7000
    );
    if (!isJsonApiResponse(res)) {
      return {
        ok: false,
        sent: 0,
        failed: 0,
        totalSubscribers: 0,
        error: 'Push-Server unter dieser Adresse nicht gefunden (Cloudflare Pages ohne API-Backend).',
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      sent?: number;
      failed?: number;
      totalSubscribers?: number;
      error?: string;
    };
    return {
      ok: Boolean(data?.ok),
      sent: Number(data?.sent || 0),
      failed: Number(data?.failed || 0),
      totalSubscribers: Number(data?.totalSubscribers || 0),
      error: data?.error,
    };
  } catch (err) {
    return {
      ok: false,
      sent: 0,
      failed: 0,
      totalSubscribers: 0,
      error: err instanceof Error ? err.message : 'Test-Push fehlgeschlagen',
    };
  }
}
