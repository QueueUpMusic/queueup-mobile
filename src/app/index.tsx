import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AuthColumns, ErrorMessage } from '@/components/auth-ui';
import { WelcomeBackground } from '@/components/welcome-background';
import { colors, Radii, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';
const logo = require('../../assets/images/queueup-logo-transparent.png');

function WelcomeButton({ children, secondary = false, onPress }: { children: string; secondary?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.secondaryButton, pressed && styles.pressed]}><Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>{children}</Text></Pressable>;
}
export default function QueueUpShellScreen() {
  const { status, error, refresh } = useAuth(); const router = useRouter();
  if (status === 'booting' || status === 'pending' || status === 'approved') return null;
  if (status === 'network_error') return <WelcomeScreen><View style={styles.centerMessage}><Text style={styles.title}>{error?.code === 'NO_INTERNET' ? 'Your internet is disconnected' : 'Can’t reach QueueUp'}</Text><Text style={styles.subtitle}>{error?.code === 'NO_INTERNET' ? 'Reconnect to the internet and try again.' : 'Your session may still be valid. Check your connection and try again.'}</Text><ErrorMessage message={error?.code === 'NO_INTERNET' ? null : error?.message} /><WelcomeButton onPress={() => void refresh()}>Try again</WelcomeButton></View></WelcomeScreen>;
  const brand = <View style={styles.brandBlock}><Image accessibilityLabel="QueueUp logo" resizeMode="contain" source={logo} style={styles.logo} /><Text style={styles.wordmark}>QueueUp</Text><Text style={styles.subtitle}>Your music league, together.</Text></View>;
  const buttons = <><WelcomeButton onPress={() => router.push('/login' as never)}>Log in</WelcomeButton><WelcomeButton onPress={() => router.push('/signup' as never)} secondary>Sign up</WelcomeButton></>;
  return <WelcomeScreen>
    {Platform.OS === 'web' ? (
      <View style={styles.webMain}><AuthColumns intro={brand}><View style={styles.webActions}>{buttons}</View></AuthColumns></View>
    ) : (
      <View style={styles.main}>{brand}<View style={styles.actions}>{buttons}</View></View>
    )}
  </WelcomeScreen>;
}
function WelcomeScreen({ children }: { children: React.ReactNode }) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <WelcomeBackground />
      {children}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  webMain: { flex: 1, justifyContent: 'center' },
  webActions: { gap: Spacing.md },
  screen: { backgroundColor: colors.background, flex: 1 }, main: { alignItems: 'center', flex: 1, justifyContent: 'space-between', paddingBottom: Spacing.lg, paddingHorizontal: Spacing.xl, paddingTop: '17%' }, brandBlock: { alignItems: 'center', justifyContent: 'center' }, logo: { height: 128, width: 128 }, wordmark: { color: colors.text, fontSize: 42, fontWeight: '900', letterSpacing: -1.5, marginTop: Spacing.md }, title: { color: colors.text, fontSize: 28, fontWeight: '900', textAlign: 'center' }, subtitle: { color: colors.textMuted, fontSize: 17, lineHeight: 24, marginTop: Spacing.sm, textAlign: 'center' }, actions: { gap: Spacing.md, maxWidth: 520, width: '100%' }, button: { alignItems: 'center', backgroundColor: colors.brand, borderRadius: Radii.medium, justifyContent: 'center', minHeight: 56, paddingHorizontal: Spacing.lg }, buttonText: { color: colors.background, fontSize: 17, fontWeight: '900' }, secondaryButton: { backgroundColor: 'rgba(18, 34, 29, 0.82)', borderColor: colors.brand, borderWidth: 1 }, secondaryButtonText: { color: colors.brandLight }, centerMessage: { alignItems: 'center', gap: Spacing.md, justifyContent: 'center', maxWidth: 520, padding: Spacing.xl, width: '100%' }, pressed: { opacity: 0.78 },
});
