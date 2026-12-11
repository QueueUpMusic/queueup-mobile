import { useCallback, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Action, ErrorMessage } from '@/components/auth-ui';
import { colors, Radii, Spacing } from '@/constants/theme';
import {
  canUseBrowserPush,
  disableBrowserPush,
  enableBrowserPush,
  getBrowserPushSettings,
  isAppleMobileBrowser,
  isInstalledWebApp,
} from '@/lib/browser-push';

export function BrowserNotificationSettings({ pending = false }: { pending?: boolean }) {
  const [settings, setSettings] = useState<Awaited<ReturnType<typeof getBrowserPushSettings>> | null>(null);
  const [permission, setPermission] = useState<NotificationPermission>('default');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const installed = typeof window !== 'undefined' && isInstalledWebApp();
  const appleMobile = typeof navigator !== 'undefined' && isAppleMobileBrowser();
  const needsInstallation = appleMobile && !installed;
  const supported = typeof window !== 'undefined' && canUseBrowserPush();

  const refresh = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      setPermission(Notification.permission);
      setSettings(await getBrowserPushSettings());
    } catch {
      setSettings(null);
      setError('Could not check browser notifications. Try again.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    if (supported && !needsInstallation) void refresh();
  }, [needsInstallation, refresh, supported]));

  const change = async () => {
    if (locked.current || !settings) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      if (settings.enabled && settings.subscription) {
        await disableBrowserPush(settings.subscription);
        setSettings({ ...settings, enabled: false, subscription: null });
      } else {
        const subscription = await enableBrowserPush(settings);
        setSettings({ ...settings, enabled: true, subscription });
      }
    } catch {
      if (Notification.permission !== 'denied') {
        setError('Could not update browser notifications. Try again.');
      }
    } finally {
      setPermission(Notification.permission);
      locked.current = false;
      setBusy(false);
    }
  };

  let description = pending ? 'Get a notification when an admin approves your account.'
    : 'Get updates when rounds open, voting starts, and results are ready.';
  if (needsInstallation) description = 'Add QueueUp to your Home Screen, then open it from there to enable notifications.';
  else if (!supported) description = 'Browser notifications need a supported browser and a secure connection.';
  else if (permission === 'denied') description = 'Notifications are blocked. Allow them in your browser or device settings, then reopen this page.';
  else if (settings?.enabled) description = 'Notifications are enabled for this browser.';
  else if (settings && !settings.key) description = 'Browser notifications are not configured on this server.';

  return <>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>Browser notifications</Text>
      <Text style={styles.body}>{description}</Text>
      <ErrorMessage message={error} />
      {supported && !needsInstallation && loading && <Text style={styles.body}>Checking notification settings…</Text>}
      {settings && !loading && (settings.enabled || (settings.key && permission !== 'denied')) ? (
        <Action disabled={busy} onPress={() => void change()} secondary={settings.enabled}>
          {busy ? 'Updating…' : settings.enabled ? 'Disable notifications' : 'Enable notifications'}
        </Action>
      ) : null}
      {!settings && error && !loading && <Action secondary onPress={() => void refresh()}>Try again</Action>}
    </View>
    {!installed && <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.title}>Install QueueUp</Text>
      <Text style={styles.body}>{appleMobile
        ? 'In Safari, open the Share menu, choose Add to Home Screen, and open QueueUp from your Home Screen.'
        : 'Use your browser’s Install QueueUp or Add to Home Screen option to open QueueUp like an app.'}</Text>
    </View>}
  </>;
}

const styles = StyleSheet.create({
  section: { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderRadius: Radii.medium, borderWidth: 1, gap: Spacing.sm, padding: Spacing.lg },
  title: { color: colors.text, fontSize: 18, fontWeight: '900' },
  body: { color: colors.textMuted, fontSize: 14, lineHeight: 21 },
});
