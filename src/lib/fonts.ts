import type { FontFamilyDefinition, FontSource } from 'expo-font';
import { Platform } from 'react-native';

/**
 * Apple's own font, San Francisco, wherever there is one: iPhones, iPads and Macs. It may not be copied to other
 * devices, so they get Inter, which was drawn along the same lines and is free to use.
 */
const system = Platform.OS === 'ios'
  || (Platform.OS === 'web' && (typeof window === 'undefined' || /Mac|iPhone|iPad/.test(window.navigator.userAgent)));

const files = () => ({
  Inter_400Regular: require('@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf') as FontSource,
  Inter_600SemiBold: require('@expo-google-fonts/inter/600SemiBold/Inter_600SemiBold.ttf') as FontSource,
  Inter_700Bold: require('@expo-google-fonts/inter/700Bold/Inter_700Bold.ttf') as FontSource,
});

/** What has to be loaded before any words are shown. */
export function toLoad(): Record<string, FontSource> | FontFamilyDefinition[] {
  if (Platform.OS === 'ios' || system) return {};
  const inter = files();
  if (Platform.OS !== 'web') return inter;
  return [{
    fontFamily: 'Inter',
    fontDefinitions: [
      { path: inter.Inter_400Regular, weight: 400 }, { path: inter.Inter_600SemiBold, weight: 600 }, { path: inter.Inter_700Bold, weight: 700 },
    ],
  }];
}

type Font = { fontFamily?: string; fontWeight?: '400' | '600' | '700' };
const font = (weight: '400' | '600' | '700', file: string): Font => Platform.select<Font>({
  android: { fontFamily: file },
  web: { fontFamily: '-apple-system, BlinkMacSystemFont, Inter, "Segoe UI", sans-serif', fontWeight: weight },
  default: { fontWeight: weight },
});

/** Styles to spread into anything that shows words. */
export const fonts = {
  regular: font('400', 'Inter_400Regular'), semibold: font('600', 'Inter_600SemiBold'), bold: font('700', 'Inter_700Bold'),
};
