import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { useAuth } from '@/context/auth';
import { registerWebAppWorker } from '@/lib/browser-push';
import { getWebNotificationRoute } from '@/lib/web-notification-route';

const clickCache = 'queueup-notification-click';
const clickKey = '/__queueup_notification_click__';
const maxClickAge = 5 * 60 * 1000;

export function WebAppBootstrap() {
  const router = useRouter();
  const { status, user } = useAuth();
  const [destination, setDestination] = useState<{ path: string; time: number } | null>(null);
  const lastClick = useRef(0);
  const routedClick = useRef(0);

  useEffect(() => {
    let active = true;
    const accept = (path: unknown, time: unknown) => {
      if (!active || typeof path !== 'string' || typeof time !== 'number' || !Number.isFinite(time)
        || time <= lastClick.current || time > Date.now() + 1000 || Date.now() - time > maxClickAge) return;
      lastClick.current = time;
      setDestination({ path, time });
    };

    const checkForClick = async () => {
      if (document.visibilityState !== 'visible' || !('caches' in window)) return;
      try {
        const cache = await caches.open(clickCache);
        const response = await cache.match(clickKey);
        if (!response || !active) return;
        const click = await response.json();
        await cache.delete(clickKey);
        accept(click.path, click.time);
      } catch { /* The service worker can also send the tap directly. */ }
    };

    const events = 'serviceWorker' in navigator ? navigator.serviceWorker : null;
    const onMessage = ({ data, ports }: MessageEvent) => {
      if (data?.type !== 'queueup-notification-click') return;
      accept(data.path, data.time);
      ports[0]?.postMessage(true);
      void checkForClick();
    };

    const url = new URL(window.location.href);
    const path = url.pathname === '/' ? url.searchParams.get('notification') : null;
    if (path) accept(path, Number(url.searchParams.get('notificationAt')) || Date.now());

    events?.addEventListener('message', onMessage);
    window.addEventListener('focus', checkForClick);
    window.addEventListener('pageshow', checkForClick);
    document.addEventListener('visibilitychange', checkForClick);
    void checkForClick();
    void registerWebAppWorker()?.catch(() => {
      // Settings reports registration failures when needed.
    });

    return () => {
      active = false;
      events?.removeEventListener('message', onMessage);
      window.removeEventListener('focus', checkForClick);
      window.removeEventListener('pageshow', checkForClick);
      document.removeEventListener('visibilitychange', checkForClick);
    };
  }, []);

  useEffect(() => {
    // Keep the destination through the auth gate if the player needs to sign in.
    if (status !== 'approved' || !destination || destination.time <= routedClick.current) return;
    const route = getWebNotificationRoute(destination.path, Boolean(user?.is_staff || user?.is_superuser));
    routedClick.current = destination.time;
    router.replace(route);
  }, [destination, router, status, user]);

  return null;
}
