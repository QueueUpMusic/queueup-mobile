import type { Href, useRouter } from 'expo-router';
import { Platform } from 'react-native';

export function backOrHome(router: ReturnType<typeof useRouter>): void {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function backOrReplace(router: ReturnType<typeof useRouter>, fallback: Href): void {
  if (Platform.OS === 'web' && !router.canGoBack()) router.replace(fallback);
  else router.back();
}
