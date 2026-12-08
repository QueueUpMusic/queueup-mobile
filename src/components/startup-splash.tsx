import { usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { WelcomeBackground } from '@/components/welcome-background';
import { useAuth } from '@/context/auth';

const logo = require('../../assets/images/queueup-logo-transparent.png');

export function StartupSplash() {
  const { status } = useAuth();
  const pathname = usePathname();
  const visible = status === 'booting' || pathname === '/native-entry';
  const splashHidden = useRef(false);

  const hideNativeSplash = useCallback(() => {
    if (splashHidden.current) return;
    splashHidden.current = true;
    void SplashScreen.hideAsync().catch((error) => {
      if (__DEV__) console.warn('QueueUp splash screen could not be hidden:', error);
    });
  }, []);

  useEffect(() => {
    // A fast session check can finish before the startup view lays out.
    if (!visible) hideNativeSplash();
  }, [visible, hideNativeSplash]);

  if (!visible) return null;

  return (
    <View onLayout={hideNativeSplash} style={[StyleSheet.absoluteFill, styles.splash]}>
      <WelcomeBackground />
      <Image resizeMode="contain" source={logo} style={styles.logo} />
    </View>
  );
}

const styles = StyleSheet.create({
  splash: { alignItems: 'center', justifyContent: 'center' },
  logo: { height: 144, width: 144 },
});
