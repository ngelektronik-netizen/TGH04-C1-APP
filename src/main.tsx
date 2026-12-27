import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  // Clean up any legacy Workbox / dev-sw registrations & caches, then register our lightweight push-sw.js
  (async () => {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      for (const reg of registrations) {
        const scriptUrl =
          reg.active?.scriptURL ||
          reg.waiting?.scriptURL ||
          reg.installing?.scriptURL ||
          '';
        if (
          scriptUrl.includes('/dev-sw.js') ||
          scriptUrl.endsWith('/sw.js') ||
          scriptUrl.includes('/sw.js?')
        ) {
          await reg.unregister().catch(() => {});
        }
      }
      if ('caches' in window) {
        const keys = await caches.keys().catch(() => []);
        await Promise.all(
          keys
            .filter((k) => k.includes('workbox'))
            .map((k) => caches.delete(k).catch(() => false))
        );
      }
      const existing = await navigator.serviceWorker.getRegistration('/');
      const existingUrl =
        existing?.active?.scriptURL ||
        existing?.waiting?.scriptURL ||
        existing?.installing?.scriptURL ||
        '';
      if (!existing || !existingUrl.includes('/push-sw.js')) {
        await navigator.serviceWorker.register('/push-sw.js', { scope: '/' });
      } else {
        existing.update().catch(() => {});
      }
    } catch {
      // Non-fatal in restricted iframe / private browsing contexts
    }
  })();
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
