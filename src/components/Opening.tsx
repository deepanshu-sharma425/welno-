import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { space, useTheme } from '@/theme';
import { T } from './ui';

/** Covers the app while an account is being opened, so a slow connection never looks like a broken page. */
export function Opening({ text }: { text?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: colors.bg }]}>
      <ActivityIndicator size="large" color={colors.ink} />
      {text !== undefined && <T accessibilityLiveRegion="polite" color={colors.muted}>{text}</T>}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', gap: space.lg },
});
