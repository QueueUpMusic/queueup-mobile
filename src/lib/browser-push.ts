import { apiGet, apiMutation } from '@/lib/api';

const workerPath = '/queueup-worker.js';

type Preferences = {
  expo_web_push_supported?: boolean;
  webpush_public_key: string;
  subscriptions: { endpoint: string }[];
};

export function isAppleMobileBrowser() {
  return /iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isInstalledWebApp() {
  return window.matchMedia('(display-mode: standalone)').matches
    || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function canUseBrowserPush() {
  return window.isSecureContext && 'serviceWorker' in navigator
    && 'PushManager' in window && 'Notification' in window;
}

export function registerWebAppWorker() {
  if (!window.isSecureContext || !('serviceWorker' in navigator)) return;
  return navigator.serviceWorker.register(workerPath);
}

export async function getBrowserPushSettings() {
  await registerWebAppWorker();
  const [registration, preferences] = await Promise.all([
    navigator.serviceWorker.ready,
    apiGet<Preferences>('notifications/'),
  ]);
  const subscription = await registration.pushManager.getSubscription();
  return {
    registration,
    subscription,
    key: preferences.expo_web_push_supported ? preferences.webpush_public_key : '',
    enabled: !!subscription && preferences.subscriptions.some(({ endpoint }) => endpoint === subscription.endpoint),
  };
}

type BrowserPushSettings = Awaited<ReturnType<typeof getBrowserPushSettings>>;

function applicationServerKey(value: string) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (char) => char.charCodeAt(0));
}

export async function enableBrowserPush(settings: BrowserPushSettings) {
  // Subscribe directly from the click handler so Safari can request permission.
  const subscription = settings.subscription ?? await settings.registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: applicationServerKey(settings.key),
  });
  try {
    await apiMutation('push/subscriptions/', 'POST', { ...subscription.toJSON(), client: 'expo-web' });
  } catch (error) {
    if (!settings.subscription) await subscription.unsubscribe().catch(() => false);
    throw error;
  }
  return subscription;
}

export async function disableBrowserPush(subscription: PushSubscription) {
  await apiMutation('push/subscriptions/', 'DELETE', { endpoint: subscription.endpoint });
  await subscription.unsubscribe();
}

export async function unregisterBrowserPushOnLogout() {
  try {
    if (!canUseBrowserPush()) return;
    const registration = await navigator.serviceWorker.getRegistration('/');
    if (!registration?.active || new URL(registration.active.scriptURL).pathname !== workerPath) return;
    const subscription = await registration.pushManager.getSubscription();
    if (!subscription) return;
    // Stop delivery on this browser even if Django cannot remove the endpoint.
    await Promise.allSettled([
      subscription.unsubscribe(),
      apiMutation('push/subscriptions/', 'DELETE', { endpoint: subscription.endpoint }),
    ]);
  } catch { /* Logout is still available if the browser no longer supports push. */ }
}
