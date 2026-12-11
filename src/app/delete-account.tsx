import { useRef, useState } from 'react';
import { useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { Action, AuthFrame, ErrorMessage, Field, styles } from '@/components/auth-ui';
import { colors, Radii, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { ApiError } from '@/types';

export default function DeleteAccountScreen() {
  const { deleteAccount, status } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const ready = username.trim() && password && confirmation.trim() === 'DELETE';

  const submit = async () => {
    if (locked.current || !ready) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount({ username: username.trim(), password, confirmation });
      router.replace('/account-deleted');
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : ApiError.networkError('Couldn’t confirm deletion. Please try again.'));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <AuthFrame intro={{ title: 'Delete account', subtitle: 'This permanently deletes your account and personal information. Past submissions and votes will remain in league history anonymously.' }}>
        <Field label="Username" value={username} onChangeText={setUsername} autoCapitalize="none" autoComplete="username" autoCorrect={false} editable={!busy} />
        <Field label="Password" value={password} onChangeText={setPassword} autoComplete="current-password" secureTextEntry editable={!busy} />
        <Field label="Type DELETE to confirm" value={confirmation} onChangeText={setConfirmation} autoCapitalize="characters" autoCorrect={false} editable={!busy} />
        <ErrorMessage message={error?.message} fieldErrors={error?.fieldErrors} />
        <Pressable accessibilityRole="button" disabled={!ready || busy} onPress={() => void submit()} style={[deletionStyles.button, (!ready || busy) && deletionStyles.disabled]}>
          <Text style={styles.buttonText}>{busy ? 'Deleting account…' : 'Permanently delete account'}</Text>
        </Pressable>
        <Action secondary disabled={busy} onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace(status === 'pending' ? '/pending' : '/settings');
        }}>Cancel</Action>
      </AuthFrame>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const deletionStyles = StyleSheet.create({
  button: { alignItems: 'center', backgroundColor: colors.danger, borderRadius: Radii.small, justifyContent: 'center', marginTop: Spacing.md, minHeight: 52, paddingHorizontal: Spacing.md },
  disabled: { opacity: 0.5 },
});
