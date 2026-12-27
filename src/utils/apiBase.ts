/**
 * Centralized API URL builder & response guard for deployments where the
 * frontend (e.g. Cloudflare Pages / Workers static build) may be hosted
 * separately from the Node/Express backend (`server.ts`).
 *
 * Set `VITE_API_BASE_URL` in Cloudflare Pages / Vite env vars to point at your
 * running Express backend (e.g. `https://your-backend.run.app`).
 * Leave empty when frontend and backend are served from the same origin.
 */

const rawBase =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  typeof import.meta.env.VITE_API_BASE_URL === 'string'
    ? import.meta.env.VITE_API_BASE_URL
    : '';

const NORMALIZED_API_BASE = rawBase.trim().replace(/\/+$/, '');

let relayUnavailableDetected = false;
let relayCheckInFlight: Promise<boolean> | null = null;

export function getApiBaseUrl(): string {
  return NORMALIZED_API_BASE;
}

export function hasExplicitApiBaseUrl(): boolean {
  return NORMALIZED_API_BASE.length > 0;
}

export function isLikelyStaticHostWithoutBackend(): boolean {
  if (NORMALIZED_API_BASE) return false;
  if (typeof window === 'undefined') return false;
  const host = (window.location.hostname || '').toLowerCase();
  if (!host) return false;
  return host.endsWith('.pages.dev') || host.endsWith('.workers.dev');
}

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return NORMALIZED_API_BASE ? `${NORMALIZED_API_BASE}${normalizedPath}` : normalizedPath;
}

export function isJsonApiResponse(res: Response): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  return ct.includes('application/json');
}

export function isApiRelayMarkedUnavailable(): boolean {
  return relayUnavailableDetected;
}

export function markApiRelayUnavailable(): void {
  relayUnavailableDetected = true;
}

export function resetApiRelayAvailability(): void {
  relayUnavailableDetected = false;
}

/**
 * Wrapper around `fetch` that automatically resolves `/api/*` against
 * `VITE_API_BASE_URL` and detects static SPA HTML fallbacks (e.g. Cloudflare
 * Pages returning `index.html` with 200 OK instead of JSON).
 */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(apiUrl(path), init);
  if (path.startsWith('/api/') && !path.startsWith('/api/live-events')) {
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || (res.status === 404 && !NORMALIZED_API_BASE)) {
      relayUnavailableDetected = true;
    } else if (res.ok && ct.includes('application/json')) {
      relayUnavailableDetected = false;
    }
  }
  return res;
}

/**
 * Lightweight probe to determine whether an Express API backend is reachable
 * on the current origin (or `VITE_API_BASE_URL`). Useful before opening
 * EventSource `/api/live-events` on static hosts like Cloudflare Pages.
 */
export async function probeApiBackend(timeoutMs = 3500): Promise<boolean> {
  if (relayUnavailableDetected && !NORMALIZED_API_BASE) return false;
  if (relayCheckInFlight) return relayCheckInFlight;

  relayCheckInFlight = (async () => {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(apiUrl('/api/health'), {
        method: 'GET',
        cache: 'no-store',
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (res.ok && isJsonApiResponse(res)) {
        relayUnavailableDetected = false;
        return true;
      }
      // Fallback check for older server versions without /api/health
      if (res.status === 404 && !NORMALIZED_API_BASE) {
        const res2 = await fetch(apiUrl('/api/push/vapid-public-key'), {
          method: 'GET',
          cache: 'no-store',
          ...(controller ? { signal: controller.signal } : {}),
        });
        if (res2.ok && isJsonApiResponse(res2)) {
          relayUnavailableDetected = false;
          return true;
        }
      }
      relayUnavailableDetected = true;
      return false;
    } catch {
      if (isLikelyStaticHostWithoutBackend()) {
        relayUnavailableDetected = true;
      }
      return false;
    } finally {
      if (timer) clearTimeout(timer);
      relayCheckInFlight = null;
    }
  })();

  return relayCheckInFlight;
}
