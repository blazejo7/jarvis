// Jarvis service worker: shows alarms, reminders and check-ins as phone notifications even when Jarvis is closed.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json() } catch { d = { text: e.data && e.data.text() } }
  const alarm = d.kind === 'alarm';
  e.waitUntil(self.registration.showNotification(alarm ? '⏰ ' + (d.title || 'WAKE UP') : 'J.A.R.V.I.S. · ' + (d.title || ''), {
    body: d.text || '', tag: alarm ? 'alarm-' + d.id : 'jarvis-' + (d.kind || 'msg'), renotify: true,
    requireInteraction: alarm || d.kind === 'question', vibrate: alarm ? [800, 200, 800, 200, 800, 200, 800] : [120, 60, 120],
    icon: 'icon-192.png', badge: 'icon-192.png', data: d,
    actions: alarm ? [{ action: 'stop', title: "I'm up" }, { action: 'snooze', title: 'Snooze 9' }] : [],
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {}, act = d.kind === 'alarm' ? (e.action || 'stop') : '';
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = list[0];
    if (c) { await c.focus(); if (act) c.postMessage({ alarmAction: act, id: d.id }); return }
    await self.clients.openWindow(act ? `./?alarm=${encodeURIComponent(d.id)}&do=${act}` : './');
  })());
});
