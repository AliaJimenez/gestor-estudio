/*
 * Loaded by the service worker (see vite.config.ts, workbox.importScripts).
 *   push               a notification sent by the sync server (Pomodoro or block ended)
 *   notificationclick  tapping a notification focuses the open app, or opens it
 */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Gestor de estudio', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Gestor de estudio', {
      body: data.body || '',
      tag: data.tag || 'gestor-estudio',
      renotify: true,
      icon: 'pwa-192x192.png',
      badge: 'pwa-64x64.png',
      vibrate: [250, 120, 250],
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ('focus' in client) return client.focus();
      }
      return self.clients.openWindow ? self.clients.openWindow('./') : undefined;
    }),
  );
});
