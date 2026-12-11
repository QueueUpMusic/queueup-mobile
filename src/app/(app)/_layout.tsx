import { Tabs } from 'expo-router';
import { Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QueueUpIcon } from '@/components/queueup-icon';
import { colors } from '@/constants/theme';
import { useAuth } from '@/context/auth';
import { useWebHeaderNavigation } from '@/hooks/use-web-header-navigation';

const hideTabBar = () => null;

export default function PlayerTabsLayout() {
  const { user } = useAuth();
  const showHeaderNavigation = useWebHeaderNavigation();
  const { bottom } = useSafeAreaInsets();
  const webTabs = Platform.OS === 'web' && !showHeaderNavigation;
  const isStaff = Boolean(user?.is_staff || user?.is_superuser);
  return <Tabs tabBar={showHeaderNavigation ? hideTabBar : undefined} screenOptions={{
    headerShown: false,
    tabBarActiveTintColor: colors.brand,
    tabBarInactiveTintColor: colors.textMuted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, ...(webTabs ? { height: 60 + bottom } : {}) },
    tabBarItemStyle: { paddingTop: 5 },
    tabBarLabelPosition: webTabs ? 'below-icon' : undefined,
    tabBarLabelStyle: { fontWeight: '700', marginTop: 2 },
  }}>
    <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <QueueUpIcon color={color} name="home" /> }} />
    <Tabs.Screen name="archive" options={{ title: 'Archive', tabBarIcon: ({ color }) => <QueueUpIcon color={color} name="archive" /> }} />
    <Tabs.Screen name="rankings" options={{ title: 'Ranks', tabBarIcon: ({ color }) => <QueueUpIcon color={color} name="rankings" /> }} />
    <Tabs.Screen name="admin" options={{ href: isStaff ? undefined : null, title: 'Admin', tabBarIcon: ({ color }) => <QueueUpIcon color={color} name="admin" /> }} />
  </Tabs>;
}
