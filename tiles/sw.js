// Tiles service worker: notifications only. It has no fetch handler and caches
// nothing, so updates still arrive the same way as before (close and reopen).

const LINES = [
  '🧩 A new puzzle is waiting for you',
  'Can you beat your best score today?',
  'Your tiles miss you 👀',
  'New challenge unlocked 🔓',
  'Time for a quick game?',
];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  // iPhone requires a visible notification for every push, so always show one.
  // The push carries no message text: the alert only looks like a game reminder.
  let data = {}; try { data = e.data ? e.data.json() : {}; } catch (err) {}
  const body = data.c ? 'A live challenge just started ⏱ Join now!' : LINES[Math.floor(Math.random() * LINES.length)];
  e.waitUntil(Promise.all([
    self.registration.showNotification('Tiles', { body, tag: 'tiles', icon: 'icon-180.png' }),
    self.navigator && self.navigator.setAppBadge ? self.navigator.setAppBadge(1).catch(() => {}) : null,
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all.length) return all[0].focus();
    return self.clients.openWindow('./');
  })());
});
