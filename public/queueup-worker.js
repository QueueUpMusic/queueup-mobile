/* global caches, clients, self */
const icon = '/icons/queueup-192.png';
const clickCache = 'queueup-notification-click';
const clickKey = '/__queueup_notification_click__';

function notificationDestination(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
  try {
    const destination = new URL(value, self.location.origin);
    if (destination.origin === self.location.origin) return destination.pathname;
  } catch { /* Use QueueUp Home when the notification has no valid path. */ }
  return '/';
}

self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', (event) => event.waitUntil(clients.claim()));

// Leave all navigation and API responses to the network, including signed-in pages.
self.addEventListener('push', (event) => {
  let payload;
  try { payload = event.data?.json(); } catch { /* Use the default message for invalid payloads. */ }
  const title = typeof payload?.title === 'string' && payload.title ? payload.title : 'QueueUp';
  event.waitUntil(self.registration.showNotification(title, {
    body: typeof payload?.body === 'string' ? payload.body : 'There is a new update.',
    tag: typeof payload?.tag === 'string' ? payload.tag : undefined,
    icon,
    data: { url: payload?.url },
  }));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const click = {
    type: 'queueup-notification-click',
    path: notificationDestination(event.notification.data?.url),
    time: Date.now(),
  };
  event.waitUntil((async () => {
    // If iOS reopens the app at its start URL, the page can still read the tap.
    try {
      const cache = await caches.open(clickCache);
      await cache.put(clickKey, new Response(JSON.stringify(click)));
    } catch { /* The message and launch URL still carry the destination. */ }

    const windows = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => new URL(client.url).origin === self.location.origin);
    const launch = new URL('/', self.location.origin);
    launch.searchParams.set('notification', click.path);
    launch.searchParams.set('notificationAt', String(click.time));
    if (existing) {
      const channel = new MessageChannel();
      let timeout;
      const handled = new Promise((resolve) => {
        timeout = setTimeout(() => resolve(false), 600);
        channel.port1.onmessage = () => resolve(true);
      });
      try {
        existing.postMessage(click, [channel.port2]);
        const focused = await existing.focus();
        if (await handled) return focused;
        // A tab loaded before this worker update may not have a message listener.
        const updated = await existing.navigate(launch.href);
        if (updated) return await updated.focus();
      } catch { /* The window may have closed before it could receive the tap. */ }
      finally {
        clearTimeout(timeout);
        channel.port1.close();
      }
    }

    return clients.openWindow(launch.href);
  })());
});
