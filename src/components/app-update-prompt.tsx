import { applicationId, nativeApplicationVersion } from 'expo-application';
import { useEffect } from 'react';
import { Alert, AppState, Linking, Platform, type AppStateStatus } from 'react-native';

import { apiGet } from '@/lib/api';

const storeUrls = {
  ios: 'https://apps.apple.com/app/id6811379575',
  android: 'https://play.google.com/store/apps/details?id=com.queueupmusic.queueup',
};

export function AppUpdatePrompt() {
  useEffect(() => {
    const platform = Platform.OS;
    if (platform !== 'ios' && platform !== 'android') return;
    if (applicationId !== 'com.queueupmusic.queueup' || !nativeApplicationVersion) return;

    const query = new URLSearchParams({ platform, version: nativeApplicationVersion });
    let appState = AppState.currentState;
    let request: AbortController | undefined;
    let pendingMessage: string | undefined;
    let alertVisible = false;

    const showPrompt = () => {
      if (appState !== 'active' || pendingMessage === undefined || alertVisible) return;
      const message = pendingMessage || 'A new version of QueueUp is available. Update to get the latest features and fixes.';
      pendingMessage = undefined;
      alertVisible = true;

      const dismiss = () => { alertVisible = false; };
      Alert.alert('Update QueueUp', message, [
        { text: 'Later', style: 'cancel', onPress: dismiss },
        { text: 'Update', isPreferred: true, onPress: () => {
          dismiss();
          void Linking.openURL(storeUrls[platform]).catch(() => {
            Alert.alert('Could not open the store', 'Open your app store and search for QueueUp to update.');
          });
        } },
      ], { cancelable: false });
    };

    const checkForUpdate = async () => {
      const controller = new AbortController();
      const alreadyPrompted = alertVisible;
      request = controller;
      try {
        const result = await apiGet<{ message: string | null }>(`mobile/update/?${query}`, controller.signal);
        if (!controller.signal.aborted && !alreadyPrompted && typeof result?.message === 'string') {
          pendingMessage = result.message.trim();
          showPrompt();
        }
      } catch {
        // The update check is optional, including when offline or on an older backend.
      }
    };

    const handleAppStateChange = (next: AppStateStatus) => {
      appState = next;
      if (next === 'background') {
        request?.abort();
        request = undefined;
        pendingMessage = undefined;
      } else if (next === 'active') {
        if (!request) void checkForUpdate();
        showPrompt();
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    if (appState === 'active') void checkForUpdate();
    return () => {
      subscription.remove();
      request?.abort();
    };
  }, []);

  return null;
}
