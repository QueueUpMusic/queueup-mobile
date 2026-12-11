import { useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';
import { Action, AuthFrame, ErrorMessage, Field } from '@/components/auth-ui';
import { useAuth } from '@/context/auth';
import { confirmPasswordReset } from '@/lib/api';
import { ApiError } from '@/types';

export default function ResetPasswordScreen() {
  const router = useRouter();
  const { status, refresh } = useAuth();
  const params = useLocalSearchParams<{ uid?: string; token?: string }>();
  const [webFragment] = useState(() => (
    new URLSearchParams(Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hash.slice(1) : '')
  ));
  const uid = Platform.OS === 'web' ? webFragment.get('uid') : params.uid;
  const token = Platform.OS === 'web' ? webFragment.get('token') : params.token;
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const locked = useRef(false);

  const submit = async () => {
    if (locked.current || !uid || !token || !password || password !== confirmation) return;
    locked.current = true;
    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset({ uid, token, password, password_confirm: confirmation });
      setDone(true);
      setPassword('');
      setConfirmation('');
      await refresh({ silent: true });
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : ApiError.networkError('Couldn’t reset the password. Please try again.'));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  const invalid = !uid || !token || error?.code === 'invalid_reset_link';
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
      <AuthFrame intro={{
        title: done ? 'Password updated' : 'Choose a new password',
        subtitle: done ? 'If you started in the QueueUp app, return to the app and log in with your new password. You can also continue here in your browser.' : 'Enter and confirm your new QueueUp password.',
      }}>
        {done ? <Action disabled={busy} onPress={() => router.replace(status === 'approved' ? '/(app)' : status === 'pending' ? '/pending' : '/login')}>{Platform.OS === 'web' ? 'Continue in browser' : 'Continue'}</Action> : invalid ? <>
          <ErrorMessage message={error?.message ?? 'This reset link is invalid or has expired.'} />
          <Action onPress={() => router.replace('/password-reset')}>Request a new link</Action>
        </> : <>
          <Field label="New password" value={password} onChangeText={setPassword} autoComplete="new-password" secureTextEntry editable={!busy} />
          <Field label="Confirm new password" value={confirmation} onChangeText={setConfirmation} autoComplete="new-password" secureTextEntry editable={!busy} />
          <ErrorMessage message={error?.message} fieldErrors={error?.fieldErrors} />
          <Action disabled={busy || !password || password !== confirmation} onPress={() => void submit()}>{busy ? 'Saving…' : 'Update password'}</Action>
        </>}
      </AuthFrame>
    </ScrollView>
  </KeyboardAvoidingView>;
}
