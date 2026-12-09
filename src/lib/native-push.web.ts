export type { NativePushStatus } from './native-push';

export async function getNativePushStatus() {
  return { permission: 'denied', registered: false } as const;
}

export async function enableNativePush() {
  return { status: 'failed', message: 'Native notifications are unavailable on the web.' } as const;
}

export async function refreshNativePushRegistration() {}
export async function unregisterNativePush() {}
export async function disableNativePush() {}
export async function scheduleLocalTestNotification() {}

export function addNativePushTokenListener() {
  return null;
}
