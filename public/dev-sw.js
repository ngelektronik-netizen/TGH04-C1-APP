/* Self-unregistering cleanup script for legacy dev-sw.js registrations */
self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    (async function () {
      try {
        if (typeof caches !== 'undefined') {
          const keys = await caches.keys();
          await Promise.all(keys.map(function (k) { return caches.delete(k); }));
        }
      } catch (_) {}
      try {
        await self.registration.unregister();
      } catch (_) {}
      try {
        const list = await self.clients.matchAll({ type: 'window' });
        list.forEach(function (client) {
          if (client && 'navigate' in client && client.url) {
            client.navigate(client.url).catch(function () {});
          }
        });
      } catch (_) {}
    })()
  );
});
