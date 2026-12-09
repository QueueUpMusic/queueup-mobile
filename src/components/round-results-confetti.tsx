import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, useWindowDimensions } from 'react-native';
import { useIsFocused } from 'expo-router';

const duration = 5600;
const palette = ['#1ed760', '#ffffff', '#ffd765', '#49a7ff'];

function createPieces() {
  return Array.from({ length: Platform.OS === 'web' ? 100 : 56 }, (_, index) => ({
    color: palette[index % palette.length],
    left: Math.random() * 100,
    delay: Math.random() * 0.25,
    travel: 0.7 + Math.random() * 0.3,
    drift: (Math.random() - 0.5) * 130,
    rotation: Math.random() * 360,
    spin: (Math.random() - 0.5) * 1080,
    size: 3 + Math.random() * 5,
  }));
}

function prefersReducedMotion() {
  if (Platform.OS === 'web') return Promise.resolve(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  return AccessibilityInfo.isReduceMotionEnabled();
}

export function RoundResultsConfetti() {
  const { height } = useWindowDimensions();
  const focused = useIsFocused();
  const [progress] = useState(() => new Animated.Value(0));
  const [pieces, setPieces] = useState<ReturnType<typeof createPieces>>([]);
  const played = useRef(false);

  useEffect(() => {
    if (!focused || played.current) return;
    let active = true;
    const animation = Animated.timing(progress, {
      duration,
      easing: Easing.linear,
      toValue: 1,
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    void prefersReducedMotion().then((reduced) => {
      if (!active || reduced) return;
      played.current = true;
      setPieces(createPieces());
      animation.start(() => {
        if (active) setPieces([]);
      });
    }).catch(() => {});
    return () => {
      active = false;
      animation.stop();
      setPieces([]);
    };
  }, [focused, progress]);

  if (!focused || !pieces.length) return null;
  return (
    <Animated.View
      aria-hidden
      importantForAccessibility="no-hide-descendants"
      style={[styles.overlay, { opacity: progress.interpolate({ inputRange: [0, 0.78, 1], outputRange: [1, 1, 0] }) }]}
    >
      {pieces.map((piece, index) => (
        <Animated.View key={index} style={[styles.piece, {
          backgroundColor: piece.color,
          height: piece.size * 1.8,
          left: `${piece.left}%`,
          width: piece.size,
          transform: [
            { translateY: progress.interpolate({
              inputRange: [piece.delay, piece.travel],
              outputRange: [-24, height + 32],
              extrapolateLeft: 'clamp',
            }) },
            { translateX: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, piece.drift * 0.32 + 14, piece.drift] }) },
            { rotate: progress.interpolate({ inputRange: [0, 1], outputRange: [`${piece.rotation}deg`, `${piece.rotation + piece.spin}deg`] }) },
          ],
        }]} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, overflow: 'hidden', pointerEvents: 'none', zIndex: 1 },
  piece: { borderRadius: 1, position: 'absolute', top: 0 },
});
