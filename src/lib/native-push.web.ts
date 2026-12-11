import { unregisterBrowserPushOnLogout } from '@/lib/browser-push';

export type { NativePushStatus } from './native-push';

export async function getNativePushStatus() {
  return { permission: 'denied', registered: false } as const;
}

export async function enableNativePush() {
  return { status: 'failed', message: 'Native notifications are unavailable on the web.' } as const;
}

export async function refreshNativePushRegistration() {}
// The shared logout hook detaches the active device on each platform.
export const unregisterNativePush = unregisterBrowserPushOnLogout;
export async function disableNativePush() {}
export async function scheduleLocalTestNotification() {}

export function addNativePushTokenListener() {
  return null;
}
