import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, ErrorMessage } from '@/components/auth-ui';
import { CachedImage } from '@/components/cached-image';
import { resolveServerUrl } from '@/config/server';
import { colors, Radii, Spacing } from '@/constants/theme';
import { SeasonSummary } from '@/types';

const defaultDescription = 'A fresh season of QueueUp is here. New rounds, new rankings, and another shot at glory.';

export function SeasonWelcome({ season, onEnter }: {
  season: SeasonSummary;
  onEnter: (seasonId: number) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);
  const bannerUrl = resolveServerUrl(season.banner_url);

  const enter = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    setError(null);
    try {
      await onEnter(season.id);
    } catch {
      setError('We couldn’t save your season welcome. Please try again.');
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.backdrop}>
      <View accessibilityViewIsModal style={styles.card}>
        <ScrollView bounces={false} style={styles.scroll}>
          {bannerUrl ? (
            <CachedImage
              accessible
              accessibilityLabel={season.name}
              contentFit="cover"
              source={{ uri: bannerUrl }}
              style={styles.banner}
            />
          ) : null}
          <View style={styles.content}>
            <Text style={styles.kicker}>A new season begins</Text>
            <Text accessibilityRole="header" style={styles.title}>{season.name}</Text>
            <Text style={styles.description}>{season.description || defaultDescription}</Text>
            <ErrorMessage message={error} />
            <Action disabled={saving} onPress={() => void enter()}>
              {saving ? 'Saving…' : 'Enter the season'}
            </Action>
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  backdrop: { alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.78)', flex: 1, justifyContent: 'center', padding: Spacing.lg },
  card: { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderRadius: Radii.large, borderWidth: 1, maxHeight: '95%', maxWidth: 520, overflow: 'hidden', width: '100%' },
  scroll: { flexGrow: 0 },
  banner: { aspectRatio: 2.5, backgroundColor: colors.surfaceHighest, width: '100%' },
  content: { gap: Spacing.md, padding: Spacing.xl },
  kicker: { color: colors.brandLight, fontSize: 13, fontWeight: '800', textAlign: 'center' },
  title: { color: colors.text, fontSize: 28, fontWeight: '900', textAlign: 'center' },
  description: { color: colors.textMuted, fontSize: 16, lineHeight: 25, textAlign: 'center' },
});
