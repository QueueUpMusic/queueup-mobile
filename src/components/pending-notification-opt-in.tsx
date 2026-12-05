import { useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, Radii, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { enableNativePush } from '@/lib/native-push';

export function PendingNotificationOptIn() {
  const { onboarding, acknowledgeNativePushPrompt } = useAuth();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [denied, setDenied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (Platform.OS === 'web') return null;
  const notificationsEnabled = enabled || onboarding?.native_notifications_enabled === true;

  const enable = async () => {
    if (locked.current || notificationsEnabled) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await enableNativePush();
      if (result.status === 'denied') {
        setDenied(true);
        return;
      }
      if (result.status === 'failed') {
        setError(result.message ?? 'We could not enable notifications. Please try again.');
        return;
      }
      await acknowledgeNativePushPrompt();
      setEnabled(true);
      setDenied(false);
    } catch {
      setError('We could not save your notification choice. Please try again.');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  return <View style={styles.card}>
    <Text style={styles.title}>{notificationsEnabled ? 'You’re in the loop' : 'Know when you’re approved'}</Text>
    <Text style={styles.body}>{notificationsEnabled ? 'Notifications are enabled. We’ll let you know when your account is approved.' : 'Turn on notifications and we’ll let you know as soon as an admin approves your account.'}</Text>
    {denied && !notificationsEnabled ? <Text style={styles.body}>Allow QueueUp notifications in your device settings, then tap Enable notifications again.</Text> : null}
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    <Pressable accessibilityRole="button" accessibilityState={{ busy, disabled: busy || notificationsEnabled }} disabled={busy || notificationsEnabled} onPress={() => void enable()} style={({ pressed }) => [styles.button, pressed && styles.pressed, busy && styles.disabled]}>
      {busy ? <ActivityIndicator color={colors.background} /> : <Text style={styles.buttonText}>{notificationsEnabled ? 'Notifications enabled' : 'Enable notifications'}</Text>}
    </Pressable>
    {denied && !notificationsEnabled ? <Pressable accessibilityRole="button" onPress={() => void Linking.openSettings().catch(() => setError('Open your device settings to allow QueueUp notifications.'))}><Text style={styles.settings}>Open device settings</Text></Pressable> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#102b1b', borderColor: colors.brand, borderRadius: Radii.medium, borderWidth: 1, gap: Spacing.sm, padding: Spacing.lg, boxShadow: '0 4px 20px rgba(32, 223, 114, 0.16)' },
  title: { color: colors.brandLight, fontSize: 20, fontWeight: '900' },
  body: { color: colors.text, fontSize: 14, lineHeight: 21 },
  button: { alignItems: 'center', backgroundColor: colors.brand, borderRadius: Radii.small, justifyContent: 'center', minHeight: 52, paddingHorizontal: Spacing.lg },
  buttonText: { color: colors.background, fontSize: 16, fontWeight: '900' },
  settings: { color: colors.brandLight, fontSize: 14, fontWeight: '800', paddingVertical: Spacing.sm, textAlign: 'center' },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  pressed: { opacity: 0.78 },
  disabled: { opacity: 0.55 },
});
