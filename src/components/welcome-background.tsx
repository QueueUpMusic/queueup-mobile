import { StyleSheet, View } from 'react-native';

import { colors } from '@/constants/theme';

const barHeights = [0.35, 0.58, 0.8, 0.45, 0.68, 0.3, 0.52];

export function WelcomeBackground() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.background]}>
      <View style={styles.glowLarge} />
      <View style={styles.glowSmall} />
      <View style={styles.orbTop} />
      <View style={styles.orbBottom} />
      <View style={styles.equalizer}>
        {barHeights.map((height, index) => (
          <View key={index} style={[styles.bar, { height: `${height * 100}%` }]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  background: { backgroundColor: colors.background },
  glowLarge: { backgroundColor: 'rgba(25, 211, 109, 0.12)', borderRadius: 320, height: 640, position: 'absolute', right: -230, top: -120, width: 640 },
  glowSmall: { backgroundColor: 'rgba(61, 125, 255, 0.08)', borderRadius: 220, bottom: -110, height: 440, left: -160, position: 'absolute', width: 440 },
  orbTop: { borderColor: 'rgba(131, 255, 184, 0.18)', borderRadius: 90, borderWidth: 1, height: 180, position: 'absolute', right: '8%', top: '13%', width: 180 },
  orbBottom: { backgroundColor: 'rgba(32, 223, 114, 0.05)', borderRadius: 130, bottom: '15%', height: 260, left: '5%', position: 'absolute', width: 260 },
  equalizer: { alignItems: 'flex-end', bottom: '20%', flexDirection: 'row', gap: 7, height: 48, opacity: 0.22, position: 'absolute', right: '10%', width: 105 },
  bar: { backgroundColor: colors.brand, borderRadius: 4, flex: 1, minHeight: 10 },
});
