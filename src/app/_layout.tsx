import { DarkTheme, DefaultTheme, ThemeProvider, Stack, usePathname, useRouter } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { ActivityIndicator, Platform, useColorScheme, View } from 'react-native';
import { useEffect, useRef, useState } from 'react';
import * as Notifications from '@/lib/notification-responses';
import { AuthProvider, useAuth } from '@/context/auth';
import { StatusBar } from 'expo-status-bar';
import { AppUpdatePrompt } from '@/components/app-update-prompt';
import { OnboardingModal } from '@/components/onboarding-modal';
import { SeasonWelcome } from '@/components/season-welcome';
import { StartupSplash } from '@/components/startup-splash';
import { WebAppBootstrap } from '@/components/web-app-bootstrap';
import { enableNativePush } from '@/lib/native-push';
import { colors } from '@/constants/theme';
import { getWebPageTitle } from '@/lib/web-page-title';

if (Platform.OS !== 'web') void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  return (
    <ThemeProvider value={colorScheme === 'dark' ? DarkTheme : DefaultTheme}>
      <AuthProvider>
        <StatusBar style="light" />
        <AuthStack />
        {Platform.OS !== 'web' && <StartupSplash />}
        {(Platform.OS === 'ios' || Platform.OS === 'android') && <AppUpdatePrompt />}
        {Platform.OS === 'web' && <><WebPageTitle /><WebAppBootstrap /></>}
      </AuthProvider>
    </ThemeProvider>
  );
}

function WebPageTitle() {
  const pathname = usePathname();
  useEffect(() => {
    if (!window.navigation) document.title = getWebPageTitle(pathname);
  }, [pathname]);
  useEffect(() => {
    let frame = 0;
    const updateTitle = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        document.title = getWebPageTitle(window.location.pathname);
      });
    };
    const historyTarget = window.navigation ?? window;
    const historyEvent = window.navigation ? 'currententrychange' : 'popstate';
    historyTarget.addEventListener(historyEvent, updateTitle);
    updateTitle();
    return () => {
      historyTarget.removeEventListener(historyEvent, updateTitle);
      window.cancelAnimationFrame(frame);
    };
  }, []);
  return null;
}

function AuthStack() {
  const { status, user, onboarding, seasonWelcome, acknowledgeSeasonWelcome, acknowledgeNativePushPrompt } = useAuth();
  const isStaff = Boolean(user?.is_staff || user?.is_superuser);

  const showNativePushPrompt = Platform.OS !== 'web' && status === 'approved' && !seasonWelcome && onboarding?.native_push_prompt_seen === false && !onboarding.native_notifications_enabled;
  const handleEnableNotifications = async () => {
    const result = await enableNativePush();
    if (result.status === 'failed') return { message: result.message ?? 'We could not enable notifications right now.', keepOpen: true };
    await acknowledgeNativePushPrompt();
    return {};
  };
  const handleDismissNotifications = async () => { await acknowledgeNativePushPrompt(); };
  if (Platform.OS === 'web' && status === 'booting') {
    return <View style={webLoadingStyle}><ActivityIndicator accessibilityLabel="Checking your session" color={colors.brand} /></View>;
  }
  return <><NotificationNavigation /><Stack screenOptions={{ headerShown: false }}>
    <Stack.Screen name="native-entry" options={{ animation: 'none' }} />
    <Stack.Protected guard={status !== 'approved' && status !== 'pending'}>
      <Stack.Screen name="index" options={{ animation: 'none' }} />
    </Stack.Protected>
    <Stack.Screen name="password-reset" />
    <Stack.Screen name="reset-password" />
    <Stack.Screen name="account-deleted" />
    <Stack.Protected guard={status === 'approved' || status === 'pending'}>
      <Stack.Screen name="delete-account" />
    </Stack.Protected>
    <Stack.Protected guard={status === 'logged_out'}>
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
    </Stack.Protected>
    <Stack.Protected guard={status === 'pending'}>
      <Stack.Screen name="pending" />
    </Stack.Protected>
    <Stack.Protected guard={status === 'approved'}>
      <Stack.Screen name="(app)" />
      <Stack.Screen name="round/[id]" />
      <Stack.Screen name="round/[id]/submit" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="round/[id]/vote" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="round/[id]/vote/complete" options={{ animation: 'fade' }} />
      <Stack.Screen name="season/[id]/recap" options={{ animation: 'slide_from_right' }} />
      <Stack.Protected guard={isStaff}>
        <Stack.Screen name="admin/rounds/new" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/rounds/edit" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/rounds" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/rounds/[id]/stats" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/players" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/badges" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/badges/edit" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/countdowns" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/notifications" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/notifications/new" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/countdowns/edit" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/seasons" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="admin/seasons/new" options={{ animation: 'slide_from_right' }} />
      </Stack.Protected>
      <Stack.Screen name="profile" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="profile/[username]" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="profile/[username]/history" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="profile/edit" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="settings" />
    </Stack.Protected>
  </Stack><OnboardingModal showPushPrompt={showNativePushPrompt} onEnable={handleEnableNotifications} onDismiss={handleDismissNotifications}>
    {seasonWelcome ? <SeasonWelcome key={`${user?.id}:${seasonWelcome.id}`} season={seasonWelcome} onEnter={acknowledgeSeasonWelcome} /> : null}
  </OnboardingModal>{Platform.OS === 'web' && status === 'pending' ? <WebPendingNavigation /> : null}
  </>;
}

const webLoadingStyle = { alignItems: 'center', backgroundColor: colors.background, flex: 1, justifyContent: 'center' } as const;

function WebPendingNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (!['/pending', '/delete-account', '/reset-password', '/password-reset'].includes(pathname)) router.replace('/pending');
  }, [pathname, router]);
  return null;
}

function NotificationNavigation() {
  const router = useRouter();
  const pathname = usePathname();
  const { status } = useAuth();
  const handledResponse = useRef<string | null>(null);
  const [response, setResponse] = useState<Notifications.NotificationResponse | null | undefined>(
    Platform.OS === 'web' ? null : undefined,
  );

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    const subscription = Notifications.addNotificationResponseReceivedListener(setResponse);
    void Promise.resolve()
      .then(Notifications.getLastNotificationResponse)
      .catch((error) => {
        if (__DEV__) console.warn('QueueUp could not read the launch notification:', error);
        return null;
      })
      .then((initialResponse) => {
        if (active) setResponse((current) => current === undefined ? initialResponse : current);
      });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (response === undefined || status === 'booting') return;
    if (pathname === '/native-entry') {
      // Wait for Home to become active before pushing the notification destination.
      if (status === 'approved') router.replace('/(app)');
      else if (status === 'pending') router.replace('/pending');
      else router.replace('/');
      return;
    }
    if (status !== 'approved' || !response) return;
    const { identifier, content } = response.notification.request;
    if (handledResponse.current === identifier) return;
    handledResponse.current = identifier;
    const destination = getSafeNotificationRoute(content.data?.route) ?? '/(app)';
    if (destination !== '/(app)' || pathname !== '/') router.push(destination as never);
  }, [pathname, response, router, status]);
  return null;
}

function getSafeNotificationRoute(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const route = value.trim();
  if (route === '/' || route === '/home' || route === '/home/') return '/(app)';
  if (route === '/admin/players' || route === '/admin/players/') return '/admin/players';
  if (route.startsWith('//') || !route.startsWith('/') || route.includes('://') || route.toLowerCase().startsWith('/javascript:')) return null;

  const statsMatch = route.match(/^\/stats\/([^/]+)\/?$/);
  if (statsMatch) return `/profile/${encodeURIComponent(statsMatch[1])}`;
  const recapMatch = route.match(/^\/seasons\/(\d+)\/recap\/?$/);
  if (recapMatch) return `/season/${recapMatch[1]}/recap`;

  if (/^\/round\/\d+(?:\/(?:submit|vote))?\/?$/.test(route)) return route.replace(/\/$/, '');
  if (/^\/season\/\d+\/recap\/?$/.test(route)) return route.replace(/\/$/, '');
  if (/^\/profile(?:\/[A-Za-z0-9_.-]+)?\/?$/.test(route)) return route.replace(/\/$/, '');
  return null;
}
