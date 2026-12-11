import { useRouter } from 'expo-router';
import { Text } from 'react-native';
import { Action, AuthFrame, styles } from '@/components/auth-ui';

export default function AccountDeletedScreen() {
  const router = useRouter();
  return <AuthFrame intro={{ title: 'Account deleted', subtitle: 'Your personal information has been removed from QueueUp.' }}>
    <Text style={styles.subheading}>Past submissions and votes are now anonymous.</Text>
    <Action onPress={() => router.replace('/')}>Return to QueueUp</Action>
  </AuthFrame>;
}
