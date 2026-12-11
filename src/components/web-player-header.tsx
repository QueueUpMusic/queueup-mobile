import { useRef, useState, type ReactNode } from 'react';
import { Link, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Brand, ErrorMessage } from '@/components/auth-ui';
import { PlayerAvatar } from '@/components/player-avatar';
import { LogOutIcon, QueueUpIcon } from '@/components/queueup-icon';
import { colors, Radii, Spacing } from '@/constants/theme';
import { useAuth } from '@/context/auth';

const navigation = [
  { label: 'Home', href: '/(app)', icon: 'home' },
  { label: 'Archive', href: '/archive', icon: 'archive' },
  { label: 'Rankings', href: '/rankings', icon: 'rankings' },
  { label: 'Admin', href: '/admin', icon: 'admin' },
] as const;

export function WebPlayerHeader({ leftAction, rightAction }: { leftAction?: ReactNode; rightAction?: ReactNode }) {
  const pathname = usePathname();
  const profileSelected = pathname === '/profile';
  const { logout, user, profilePictureUrl } = useAuth();
  const isStaff = Boolean(user?.is_staff || user?.is_superuser);
  const logoutPending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signOut = async () => {
    if (logoutPending.current) return;
    logoutPending.current = true;
    setBusy(true);
    setError(null);
    try {
      await logout();
    } catch {
      setError('Could not log out. Please try again.');
    } finally {
      logoutPending.current = false;
      setBusy(false);
    }
  };

  return <View style={styles.header}>
    <View style={styles.row}>
      <View style={[styles.brandSide, styles.side]}>
        {leftAction}
        <Link asChild href="/(app)">
          <Pressable accessibilityLabel="QueueUp home" accessibilityRole="link" style={styles.brandLink}><Brand compact /></Pressable>
        </Link>
      </View>
      <View accessibilityRole="navigation" accessibilityLabel="Main navigation" style={styles.nav}>
        {navigation.filter(({ icon }) => icon !== 'admin' || isStaff).map(({ label, href, icon }) => {
          const selected = pathname === (icon === 'home' ? '/' : href);
          return <Link accessibilityLabel={label} accessibilityState={{ selected }} href={href} key={href} style={[styles.headerButton, styles.headerLink, selected && styles.selectedButton]}>
            <View aria-hidden><QueueUpIcon color={selected ? colors.brandLight : colors.textMuted} name={icon} size={18} /></View>
            <Text style={[styles.headerButtonLabel, selected && styles.selectedLabel]}>{label}</Text>
          </Link>;
        })}
      </View>
      <View style={[styles.account, styles.side]}>
        {rightAction}
        {user ? <Link asChild href="/profile"><Pressable accessibilityLabel="Open profile" accessibilityRole="link" accessibilityState={{ selected: profileSelected }} style={styles.avatar}>
          <View style={[styles.avatarRing, profileSelected && styles.selectedAvatarRing]}>
            <PlayerAvatar pictureUrl={profilePictureUrl} size={36} user={user} />
          </View>
        </Pressable></Link> : null}
        <Pressable accessibilityLabel="Log out" accessibilityRole="button" disabled={busy} onPress={() => void signOut()} style={({ pressed }) => [styles.headerButton, (busy || pressed) && styles.pressed]}>
          <View aria-hidden><LogOutIcon color={colors.textMuted} size={18} /></View>
          <Text style={styles.headerButtonLabel}>{busy ? 'Logging out…' : 'Log out'}</Text>
        </Pressable>
      </View>
    </View>
    {error ? <View style={styles.error}><ErrorMessage message={error} /></View> : null}
  </View>;
}

const styles = StyleSheet.create({
  header: { backgroundColor: colors.background, borderBottomColor: colors.borderSoft, borderBottomWidth: StyleSheet.hairlineWidth },
  row: { alignItems: 'center', flexDirection: 'row', gap: Spacing.sm, justifyContent: 'space-between', minHeight: 72, paddingHorizontal: Spacing.xl },
  side: { flex: 1 },
  brandSide: { alignItems: 'center', flexDirection: 'row', gap: Spacing.xs, minWidth: 0 },
  brandLink: { flexShrink: 1 },
  nav: { alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs, justifyContent: 'center', paddingVertical: Spacing.xs },
  account: { alignItems: 'center', flexDirection: 'row', gap: Spacing.sm, justifyContent: 'flex-end' },
  avatar: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 44 },
  avatarRing: { borderColor: 'transparent', borderRadius: 22, borderWidth: 2, padding: 2 },
  selectedAvatarRing: { borderColor: colors.brand },
  headerButton: { alignItems: 'center', borderRadius: Radii.small, flexDirection: 'row', gap: Spacing.xs, minHeight: 44, paddingHorizontal: Spacing.sm },
  headerLink: { display: 'flex' },
  headerButtonLabel: { color: colors.text, fontSize: 14, fontWeight: '800' },
  selectedButton: { backgroundColor: colors.surfaceElevated },
  selectedLabel: { color: colors.brandLight },
  pressed: { opacity: 0.7 },
  error: { alignSelf: 'flex-end', paddingHorizontal: Spacing.xl },
});
