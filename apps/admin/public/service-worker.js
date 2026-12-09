/* A4.1 — retire the legacy CRA admin service worker.
 * Browsers that still have the old worker registered will fetch this file,
 * wipe caches, unregister, and reload. Vite copies public/ into dist/.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const client of clients) {
        if (typeof client.navigate === 'function') {
          client.navigate(client.url);
        } else {
          client.postMessage({ type: 'ryr-admin-sw-retired' });
        }
      }
    })(),
  );
});
