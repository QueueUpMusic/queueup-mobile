import { Alert } from '@/lib/alert';
import { Platform, Pressable, View, Text } from 'react-native';
import { useEffect, useState } from 'react';
import { AdminReadList, styles } from '@/components/admin-read-list';
import { PlayerAvatar } from '@/components/player-avatar';
import { ProfileLink } from '@/components/profile-link';
import { getProfile, getStaffPlayers, staffPlayerAction } from '@/lib/api';
import { StaffPlayer } from '@/types';

async function loadPlayers(query: string): Promise<StaffPlayer[]> {
  return (await getStaffPlayers(query)).players;
}

function StaffPlayerAvatar({ player }: { player: StaffPlayer }) {
  const [profilePicture, setProfilePicture] = useState<{ username: string; url: string | null } | null>(null);
  useEffect(() => {
    let active = true;
    // Older servers omit avatars from the staff list. Resolve only mounted rows,
    // without making account approval wait for the full profile endpoint.
    if (player.picture_url === undefined) {
      void getProfile(player.username).then((profile) => {
        if (active) setProfilePicture({ username: player.username, url: profile.player.picture_url });
      }).catch(() => { /* Keep the initials when a profile is unavailable. */ });
    }
    return () => { active = false; };
  }, [player.username, player.picture_url]);
  const pictureUrl = player.picture_url !== undefined ? player.picture_url : profilePicture?.username === player.username ? profilePicture.url : undefined;
  return <PlayerAvatar size={48} pictureUrl={pictureUrl} user={{ display_name: player.first_name || player.username }} />;
}

export default function StaffPlayersScreen() {
  const [reload, setReload] = useState(0); const [busy, setBusy] = useState<number | null>(null);
  const action = (player: StaffPlayer, name: string, label: string) => Alert.alert(label, `Are you sure you want to ${label.toLowerCase()} ${player.username}?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: label, style: name === 'toggle_active' ? 'destructive' : 'default', onPress: () => void (async () => {
      setBusy(player.id); try { await staffPlayerAction(player.id, name); setReload((value) => value + 1); } catch (e) { Alert.alert('Unable to update player', e instanceof Error ? e.message : 'Please try again.'); } finally { setBusy(null); }
    })() },
  ]);
  return <AdminReadList<StaffPlayer> reloadKey={reload} keyExtractor={(player) => String(player.id)} description="Approve accounts and manage player access. Newest signups appear first." empty="No players matched your search." label="Players" loadItems={loadPlayers} placeholder="Name, username, or email" renderItem={(player) => <>
    <View style={{ alignItems: 'center', flexDirection: 'row', gap: 14 }}>
      <StaffPlayerAvatar player={player} />
      <View style={{ flex: 1, gap: 2 }}><ProfileLink displayName={player.first_name || player.username} style={styles.name} username={player.username} /><Text style={styles.meta}>@{player.username} · {player.play_count} rounds{player.is_staff ? ' · Staff' : ''}{!player.approved ? ' · Waiting for approval' : ''}{!player.is_active ? ' · Inactive' : ''}</Text></View>
    </View>
    <View style={styles.actions}>{!player.approved ? <Pressable accessibilityRole={Platform.OS === 'web' ? 'button' : undefined} disabled={busy === player.id} onPress={() => action(player, 'approve', 'Approve')}><Text style={styles.action}>Approve</Text></Pressable> : null}<Pressable accessibilityRole={Platform.OS === 'web' ? 'button' : undefined} disabled={busy === player.id} onPress={() => action(player, 'toggle_active', player.is_active ? 'Deactivate' : 'Reactivate')}><Text style={styles.action}>{player.is_active ? 'Deactivate' : 'Reactivate'}</Text></Pressable><Pressable accessibilityRole={Platform.OS === 'web' ? 'button' : undefined} disabled={busy === player.id} onPress={() => action(player, 'toggle_staff', player.is_staff ? 'Remove staff' : 'Make staff')}><Text style={styles.action}>{player.is_staff ? 'Remove staff' : 'Make staff'}</Text></Pressable></View>
  </>} title="Players" />;
}
