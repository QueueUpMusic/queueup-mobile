import { PropsWithChildren } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from '@/components/queueup-icon';
import { colors, Spacing } from '@/constants/theme';
import { backOrHome } from '@/lib/navigation';
export function AdminFormShell({ title, children }: PropsWithChildren<{ title: string }>) { const router = useRouter(); const insets = useSafeAreaInsets(); return <View style={styles.screen}><View style={[styles.header, { paddingTop: insets.top + Spacing.sm }]}><Pressable accessibilityLabel="Go back" accessibilityRole="button" onPress={() => backOrHome(router)} style={styles.back}><ChevronLeft color={colors.text} /></Pressable><Text style={styles.headerTitle}>{title}</Text><View style={styles.spacer} /></View>{Platform.OS === 'web' ? <View style={styles.webForm}>{children}</View> : children}</View>; }
const styles = StyleSheet.create({ screen: { backgroundColor: colors.background, flex: 1 }, webForm: { alignSelf: 'center', flex: 1, maxWidth: 620, minHeight: 0, width: '100%' }, header: { alignItems: 'center', borderBottomColor: colors.borderSoft, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', paddingBottom: Spacing.md, paddingHorizontal: Spacing.xl }, back: { alignItems: 'center', height: 44, justifyContent: 'center', width: 44 }, headerTitle: { color: colors.text, flex: 1, fontSize: 17, fontWeight: '800', textAlign: 'center' }, spacer: { width: 44 } });
