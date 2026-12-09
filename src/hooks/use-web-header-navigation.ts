import { Platform, useWindowDimensions } from 'react-native';

const desktopNavigationWidth = 880;

export function useWebHeaderNavigation() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= desktopNavigationWidth;
}
