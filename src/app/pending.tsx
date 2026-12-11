import { Platform, ScrollView, Text } from 'react-native';
import { AuthFrame, Brand, styles } from '@/components/auth-ui';
import { AccountActions } from '@/components/account-actions';
import { BrowserNotificationSettings } from '@/components/browser-notification-settings';
import { PendingNotificationOptIn } from '@/components/pending-notification-opt-in';

export default function PendingScreen() {
  return <AuthFrame><ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}><Brand /><Text style={styles.heading}>Waiting for approval</Text><Text style={styles.subheading}>Your QueueUp account is ready. An admin just needs to approve you.</Text><Text style={styles.subheading}>Checking automatically…</Text><AccountActions beforeDelete={Platform.OS === 'web' ? <BrowserNotificationSettings pending /> : <PendingNotificationOptIn />} /></ScrollView></AuthFrame>;
}
