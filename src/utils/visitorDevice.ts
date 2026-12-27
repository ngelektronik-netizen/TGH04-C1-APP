import {
  VisitorLogEntry,
  VisitorNavEntry,
  VisitorActionEntry,
} from '../types/football';

const DEVICE_ID_KEY = 'tghilgen04_device_id_v1';
const VISIT_SESSION_TS_KEY = 'tghilgen04_visit_session_ts_v1';
const GEO_CITY_CACHE_KEY = 'tghilgen04_geo_city_v1';
const VISIT_COOLDOWN_MS = 15 * 60 * 1000; // 15 minutes between counted visits per device
let inMemoryGeoCity: string | null = null;
let geoLookupPromise: Promise<string> | null = null;

function formatCompactRegion(region?: string): string {
  const clean = (region || '').trim();
  if (!clean) return '';
  if (/north rhine-westphalia|nordrhein-westfalen/i.test(clean)) return 'NRW';
  return clean.slice(0, 28);
}

export function readCachedClientGeoCitySync(): string {
  if (inMemoryGeoCity) return inMemoryGeoCity;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(GEO_CITY_CACHE_KEY);
      if (raw && raw.trim()) {
        inMemoryGeoCity = raw.trim();
        return inMemoryGeoCity;
      }
    }
  } catch {
    // ignore storage restriction
  }
  return '';
}

export async function getCachedClientGeoCity(): Promise<string> {
  const cached = readCachedClientGeoCitySync();
  if (cached) return cached;
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return '';
  if (geoLookupPromise) return geoLookupPromise;

  geoLookupPromise = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 1800) : null;
    try {
      const res = await fetch('https://ipwho.is/?fields=success,city,region,country_code', {
        signal: controller?.signal,
      });
      if (!res.ok) return '';
      const data = (await res.json()) as {
        success?: boolean;
        city?: string;
        region?: string;
        country_code?: string;
      };
      if (!data?.success) return '';
      const city = String(data.city || '').trim();
      const region = formatCompactRegion(data.region);
      const cc = String(data.country_code || '').trim().toUpperCase();
      if (!city && !region) return '';
      const place = [city, region && region.toLowerCase() !== city.toLowerCase() ? region : '']
        .filter(Boolean)
        .join(', ');
      const formatted = cc ? `${place} (${cc})` : place;
      inMemoryGeoCity = formatted;
      try {
        window.sessionStorage?.setItem(GEO_CITY_CACHE_KEY, formatted);
      } catch {
        // ignore
      }
      return formatted;
    } catch {
      return '';
    } finally {
      if (timer) clearTimeout(timer);
    }
  })();

  return geoLookupPromise;
}

export function getOrCreateDeviceId(): string {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return `dev-srv-${Math.random().toString(36).slice(2, 8)}`;
    }
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && existing.length >= 6) {
      return existing;
    }
    const fresh = `dev-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now()
      .toString(36)
      .slice(-4)
      .toUpperCase()}`;
    window.localStorage.setItem(DEVICE_ID_KEY, fresh);
    return fresh;
  } catch {
    return `dev-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }
}

export function shouldCountNewSessionVisit(): boolean {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return true;
    const now = Date.now();
    const lastCounted = Number(window.sessionStorage.getItem(VISIT_SESSION_TS_KEY) || '0');
    if (!lastCounted || now - lastCounted > VISIT_COOLDOWN_MS) {
      window.sessionStorage.setItem(VISIT_SESSION_TS_KEY, String(now));
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export interface ClientDeviceInfo {
  deviceId: string;
  platform: string;
  browser: string;
  screenRes: string;
  deviceSummary: string;
  timezone: string;
  language: string;
}

export function getClientLocaleInfo(): { timezone: string; language: string } {
  let timezone = 'Europe/Berlin';
  let language = 'de-DE';
  try {
    if (typeof Intl !== 'undefined') {
      timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin';
    }
    if (typeof navigator !== 'undefined' && navigator.language) {
      language = navigator.language;
    }
  } catch {}
  return { timezone, language };
}

export function getClientDeviceInfo(): ClientDeviceInfo {
  const deviceId = getOrCreateDeviceId();
  const { timezone, language } = getClientLocaleInfo();
  if (typeof navigator === 'undefined') {
    return {
      deviceId,
      platform: 'Unbekannt',
      browser: 'Browser',
      screenRes: '',
      deviceSummary: 'Computer · Browser',
      timezone,
      language,
    };
  }

  const ua = navigator.userAgent || '';
  const platformRaw =
    ((navigator as unknown as { userAgentData?: { platform?: string } }).userAgentData?.platform ||
      navigator.platform ||
      '') +
    ' ' +
    ua;
  const pLower = platformRaw.toLowerCase();

  let platform = 'Computer';
  if (/iphone/i.test(ua)) platform = 'iPhone';
  else if (/ipad/i.test(ua)) platform = 'iPad';
  else if (/android/i.test(ua)) platform = /mobile/i.test(ua) ? 'Android Handy' : 'Android Tablet';
  else if (pLower.includes('win')) platform = 'Windows PC';
  else if (pLower.includes('mac')) platform = 'Mac / macOS';
  else if (pLower.includes('cros')) platform = 'Chromebook';
  else if (pLower.includes('linux')) platform = 'Linux PC';

  let browser = 'Browser';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
  else if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) browser = 'Safari';

  let screenRes = '';
  try {
    if (typeof window !== 'undefined' && window.screen?.width && window.screen?.height) {
      screenRes = `${window.screen.width}×${window.screen.height}`;
    }
  } catch {}

  const shortTag = deviceId.replace(/^dev-/, '').slice(0, 6);
  const deviceSummary = `${platform} · ${browser}${screenRes ? ` (${screenRes})` : ''} · #${shortTag}`;

  return {
    deviceId,
    platform,
    browser,
    screenRes,
    deviceSummary,
    timezone,
    language,
  };
}

export function getLocalIsoDate(date = new Date()): string {
  return date.toLocaleDateString('en-CA');
}

export function getRollingIsoDates(days: number): string[] {
  const out: string[] = [];
  const base = new Date();
  base.setHours(12, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    out.push(getLocalIsoDate(d));
  }
  return out;
}

function mergeVisitTimes(a?: number[], b?: number[]): number[] | undefined {
  const combined = [...(a || []), ...(b || [])].filter((t) => Number.isFinite(t) && t > 0);
  if (combined.length === 0) return undefined;
  const deduped = Array.from(new Set(combined)).sort((x, y) => x - y);
  return deduped.slice(-30);
}

function mergeVisitedPages(a?: VisitorNavEntry[], b?: VisitorNavEntry[]): VisitorNavEntry[] | undefined {
  const combined = [...(a || []), ...(b || [])].filter((p) => p && p.page && Number.isFinite(p.atMs));
  if (combined.length === 0) return undefined;
  combined.sort((x, y) => x.atMs - y.atMs);
  const out: VisitorNavEntry[] = [];
  for (const item of combined) {
    const prev = out[out.length - 1];
    if (prev && prev.page === item.page && Math.abs(item.atMs - prev.atMs) < 10000) {
      continue;
    }
    out.push(item);
  }
  return out.slice(-40);
}

function mergeRecordedActions(
  a?: VisitorActionEntry[],
  b?: VisitorActionEntry[]
): VisitorActionEntry[] | undefined {
  const combined = [...(a || []), ...(b || [])].filter((x) => x && x.id && x.area);
  if (combined.length === 0) return undefined;
  const byId = new Map<string, VisitorActionEntry>();
  for (const item of combined) {
    byId.set(item.id, item);
  }
  return Array.from(byId.values())
    .sort((x, y) => (y.atMs || 0) - (x.atMs || 0))
    .slice(0, 40);
}

export function mergeVisitorLogs(
  existing: VisitorLogEntry[],
  incoming: VisitorLogEntry[]
): VisitorLogEntry[] {
  const cutoffDate = getRollingIsoDates(14)[0];
  const map = new Map<string, VisitorLogEntry>();

  for (const item of [...existing, ...incoming]) {
    if (!item || !item.id || !item.date || item.date < cutoffDate) continue;
    if (item.role === 'admin' || item.role === 'admin2' || item.accountType === 'admin') continue;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
      continue;
    }
    const isIncomingNewer = (item.lastVisitMs || 0) >= (prev.lastVisitMs || 0);
    const pickName =
      item.displayName && !item.displayName.startsWith('Gast /')
        ? item.displayName
        : prev.displayName && !prev.displayName.startsWith('Gast /')
        ? prev.displayName
        : isIncomingNewer
        ? item.displayName
        : prev.displayName;

    const pickedAccountId = item.accountId || prev.accountId;
    const pickedAccountType =
      item.accountType && item.accountType !== 'guest'
        ? item.accountType
        : prev.accountType || item.accountType;
    const pickedRole =
      item.role && item.role !== 'guest' ? item.role : prev.role || item.role;

    const isPlaceholderLoc = (loc?: string) =>
      !loc || loc.includes('Netz ') || loc.includes('IPv6 ') || loc === 'Lokal';
    const pickedLocationLabel = !isPlaceholderLoc(item.locationLabel)
      ? item.locationLabel
      : !isPlaceholderLoc(prev.locationLabel)
      ? prev.locationLabel
      : item.locationLabel || prev.locationLabel;

    map.set(item.id, {
      ...(isIncomingNewer ? item : prev),
      displayName: pickName || prev.displayName || 'Gast',
      role: pickedRole || 'guest',
      accountId: pickedAccountId,
      accountType: pickedAccountType,
      linkedPlayerId: item.linkedPlayerId || prev.linkedPlayerId,
      locationLabel: pickedLocationLabel,
      timezone: item.timezone || prev.timezone,
      language: item.language || prev.language,
      firstVisitMs: Math.min(prev.firstVisitMs || Date.now(), item.firstVisitMs || Date.now()),
      lastVisitMs: Math.max(prev.lastVisitMs || 0, item.lastVisitMs || 0),
      visitCount: Math.max(prev.visitCount || 1, item.visitCount || 1),
      visitTimes: mergeVisitTimes(prev.visitTimes, item.visitTimes),
      visitedPages: mergeVisitedPages(prev.visitedPages, item.visitedPages),
      recordedActions: mergeRecordedActions(prev.recordedActions, item.recordedActions),
    });
  }

  return Array.from(map.values())
    .sort((a, b) => (b.lastVisitMs || 0) - (a.lastVisitMs || 0))
    .slice(0, 400);
}
