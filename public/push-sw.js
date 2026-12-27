/* Background Web Push & Notification Click Handler for TG Hilgen 04 C1 */
/* Works even when browser/app is closed or smartphone is in standby/lockscreen */
/* Intentionally does NOT intercept navigation or cache HTML/JS assets */

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('message', function (event) {
  if (event && event.data && event.data.type === 'SKIP_WAITING' && self.skipWaiting) {
    self.skipWaiting();
  }
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    (async function () {
      try {
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch (_) {}
      try {
        await self.clients.claim();
      } catch (_) {}
    })()
  );
});

self.addEventListener('push', function (event) {
  let payload = {
    title: 'TG Hilgen 04 C1 · Neue Mitteilung',
    body: 'Es gibt eine neue Info in der Team-App.',
    icon: '/tgh-app-icon-192.png',
    badge: '/tgh-app-icon-192.png',
    tag: 'tgh04-c1-push-' + Date.now(),
    url: '/',
    requireInteraction: false,
    renotify: true,
    vibrate: [200, 100, 200],
  };

  try {
    if (event.data) {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = Object.assign({}, payload, parsed);
      }
    }
  } catch (_) {
    try {
      const txt = event.data ? event.data.text() : '';
      if (txt) payload.body = txt;
    } catch (_) {}
  }

  const options = {
    body: payload.body,
    icon: payload.icon || '/tgh-app-icon-192.png',
    badge: payload.badge || '/tgh-app-icon-192.png',
    tag: payload.tag || 'tgh04-c1-notification',
    renotify: payload.renotify !== false,
    requireInteraction: Boolean(payload.requireInteraction),
    vibrate: Array.isArray(payload.vibrate) ? payload.vibrate : [200, 100, 200],
    timestamp: Number(payload.timestamp) || Date.now(),
    data: {
      url: payload.url || '/',
      announcementId: payload.announcementId || '',
      targetTab: payload.targetTab || 'uebersicht',
      targetInfoSection: payload.targetInfoSection || '',
      targetPollId: payload.targetPollId || '',
    },
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, options)
  );
});

self.addEventListener('pushsubscriptionchange', function (event) {
  event.waitUntil(
    (async function () {
      try {
        let appServerKey =
          event.oldSubscription &&
          event.oldSubscription.options &&
          event.oldSubscription.options.applicationServerKey;

        if (!appServerKey) {
          const res = await fetch('/api/push/vapid-public-key', { cache: 'no-store' });
          const ct = (res.headers.get('content-type') || '').toLowerCase();
          if (res.ok && ct.includes('application/json')) {
            const data = await res.json();
            if (data && data.publicKey) {
              const padding = '='.repeat((4 - (data.publicKey.length % 4)) % 4);
              const base64 = (data.publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
              const rawData = atob(base64);
              const outputArray = new Uint8Array(rawData.length);
              for (let i = 0; i < rawData.length; ++i) {
                outputArray[i] = rawData.charCodeAt(i);
              }
              appServerKey = outputArray.buffer;
            }
          }
        }
        if (!appServerKey || !self.registration.pushManager) return;

        const nextSub = await self.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: appServerKey,
        });
        const json = nextSub.toJSON();
        if (!json || !json.endpoint || !json.keys) return;
        await fetch('/api/push/subscribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ subscription: json, role: 'member', username: 'Auto-Sync' }),
        });
      } catch (_) {}
    })()
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const data = (event.notification && event.notification.data) || {};
  const targetUrl = data.url || '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if ('focus' in client) {
          try {
            client.postMessage({
              type: 'PUSH_NOTIFICATION_CLICKED',
              data: data,
            });
          } catch (_) {}
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
