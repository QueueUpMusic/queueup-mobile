import { Alert } from '@/lib/alert';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { LogOutIcon } from '@/components/queueup-icon';
import { useRouter } from 'expo-router';
import { colors, Radii, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';

export function AccountActions({ beforeDelete }: { beforeDelete?: ReactNode } = {}) {
  const { logout } = useAuth();
  const router = useRouter();
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);

  const release = () => {
    locked.current = false;
    setBusy(false);
  };

  const signOut = async () => {
    try {
      await logout();
      // The protected auth stack removes authenticated screens on success.
    } catch {
      Alert.alert('Could not sign out', 'Please try again. You may still be signed in to QueueUp on this device.');
    } finally {
      release();
    }
  };

  const handleLogout = () => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    void signOut();
  };

  return <View style={styles.actions}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={handleLogout} style={({ pressed }) => [styles.button, pressed && styles.pressed, busy && styles.disabled]}><View style={styles.row}>{busy ? <ActivityIndicator color={colors.text} /> : <LogOutIcon color={colors.text} size={21} />}<Text style={styles.text}>{busy ? 'Logging out…' : 'Log out'}</Text></View></Pressable>
    {beforeDelete}
    <Pressable accessibilityHint="Opens the account deletion form" accessibilityRole="button" disabled={busy} onPress={() => router.push('/delete-account')} style={({ pressed }) => [styles.button, pressed && styles.pressed, busy && styles.disabled]}><Text style={[styles.text, styles.destructive]}>Delete Account</Text></Pressable>
  </View>;
}

const styles = StyleSheet.create({
  actions: { gap: Spacing.md },
  button: { alignItems: 'center', backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderRadius: Radii.small, borderWidth: 1, justifyContent: 'center', minHeight: 52, paddingHorizontal: Spacing.lg },
  row: { alignItems: 'center', flexDirection: 'row', gap: Spacing.sm },
  text: { color: colors.text, fontSize: 16, fontWeight: '800' },
  destructive: { color: colors.danger },
  disabled: { opacity: 0.5 },
  pressed: { opacity: 0.76 },
});
