import { useState } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dumbbell } from '@/components/Dumbbell';
import { HeatBody } from '@/components/HeatBody';
import { Rings } from '@/components/Rings';
import { Button, LightStatusBar, PrivacyLink, T } from '@/components/ui';
import { tap } from '@/lib/haptics';
import { intro } from '@/lib/metadata';
import type { Heat } from '@/lib/training';
import { getTheme, space, ThemeContext, useTheme } from '@/theme';
import { useStore } from '@/lib/store';

const worked: Heat = { chest: 0.9, deltoids: 0.6, triceps: 0.55, quadriceps: 0.75, 'upper-back': 0.7, gluteal: 0.4 };
const none: Heat = {};
const pages = [
  { title: 'Train with a plan', text: 'Log sets and drop sets from 897 exercises, with a rest timer that starts itself.' },
  { title: 'See what you worked', text: 'Every workout lights up your muscles, then shows how long each one needs to recover.' },
  { title: 'Know if it was good', text: 'Get a score for your own goal, with what to change next time.' },
];

export const generateMetadata = () => intro;

/** Always dark, whatever the phone is set to. */
export default function WelcomeScreen() {
  const look = useStore((s) => s.look);
  return (
    <ThemeContext value={getTheme({ ...look, mode: 'Dark' }, true)}>
      <Welcome />
    </ThemeContext>
  );
}

function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [page, setPage] = useState(0);
  const art = Math.min(width - 40, height * 0.44, 400);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + space.xl, paddingBottom: insets.bottom + space.xl }}>
      <LightStatusBar />
      <T variant="heading" style={{ paddingHorizontal: space.xl }}>Welno</T>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} style={{ flex: 1 }} scrollEventThrottle={32}
        onScroll={(e) => {
          const next = Math.max(0, Math.min(pages.length - 1, Math.round(e.nativeEvent.contentOffset.x / width)));
          if (next !== page) tap();
          setPage(next);
        }}>
        {pages.map(({ title, text }, i) => (
          <View key={title} style={[styles.page, { width }]}>
            <View style={styles.art}>
              {i === 0 ? <Dumbbell size={art} back={colors.bg} accent={colors.accent} paused={page !== 0} /> : i === 1 ? (
                <View style={{ width: art }}><HeatBody heat={page === 1 ? worked : none} ms={1200} /></View>
              ) : (
                <Rings size={art} stroke={24} track={colors.panelRaised} rings={[{ progress: 0.92, color: colors.accent }]}>
                  <T variant="display">92</T>
                </Rings>
              )}
            </View>
            <T variant="title">{title}</T>
            <T color={colors.muted}>{text}</T>
          </View>
        ))}
      </ScrollView>
      <View style={styles.footer}>
        <View style={styles.dots} accessible accessibilityLabel={`Page ${page + 1} of ${pages.length}`}>
          {pages.map((p, i) => <View key={p.title} style={[styles.dot, { backgroundColor: i === page ? colors.accent : colors.panelRaised }]} />)}
        </View>
        <Button title="Create account" onPress={() => router.push('/account?mode=signup')} />
        <Button title="I have an account" bg={colors.surface} onPress={() => router.push('/account?mode=login')} />
        <PrivacyLink />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: space.xl, gap: space.md, justifyContent: 'flex-end', paddingBottom: space.xl },
  art: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: space.xl, gap: space.md },
  dots: { flexDirection: 'row', gap: space.sm, paddingBottom: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
});
