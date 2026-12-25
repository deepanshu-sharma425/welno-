import { useMemo } from 'react';
import { FlatList, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisePhoto } from '@/components/ExercisePhoto';
import { Card, IconButton, T, Touch } from '@/components/ui';
import type { IconName } from '@/data/routines';
import { light } from '@/lib/device';
import { duration, number, useWeight } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { exerciseRecords, longestStreak, workoutRecords, type ExerciseRecord } from '@/lib/records';
import { useStore } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/theme';

const date = (at: number) => new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
const open = (id: string) => router.push({ pathname: '/history/[id]', params: { id } });

/** Every personal record in one place. */
export default function RecordsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const weight = useWeight();
  const now = useNow(60_000);
  const sessions = useStore((s) => s.sessions);
  const target = useStore((s) => s.profile.gymDays);
  const list = useMemo(() => exerciseRecords(sessions), [sessions]);
  const best = useMemo(() => workoutRecords(sessions), [sessions]);
  const streak = useMemo(() => longestStreak(sessions, target), [sessions, target]);
  const heaviest = list.filter((r) => r.type === 'weight').reduce<ExerciseRecord | null>((a, r) => (r.kg > (a?.kg ?? 0) ? r : a), null);

  const highlights: { label: string; icon: IconName; value: string; detail: string; id?: string }[] = [
    ...(heaviest ? [{ label: 'Heaviest lift', icon: 'barbell' as const, value: weight.show(heaviest.kg), detail: heaviest.name, id: heaviest.sessionId }] : []),
    ...(best.volume ? [{ label: 'Most lifted in a workout', icon: 'layers' as const, value: weight.show(best.volume.value), detail: date(best.volume.at), id: best.volume.sessionId }] : []),
    ...(best.kcal ? [{ label: 'Most calories burned', icon: 'flame' as const, value: `${number(best.kcal.value)} kcal`, detail: date(best.kcal.at), id: best.kcal.sessionId }] : []),
    ...(best.seconds ? [{ label: 'Longest workout', icon: 'time' as const, value: `${Math.max(1, Math.round(best.seconds.value / 60))} min`, detail: date(best.seconds.at), id: best.seconds.sessionId }] : []),
    ...(streak ? [{ label: 'Longest streak', icon: 'calendar' as const, value: `${streak} ${streak === 1 ? 'week' : 'weeks'}`, detail: `At ${target} gym ${target === 1 ? 'day' : 'days'} a week` }] : []),
  ];

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      data={list}
      keyExtractor={(r) => r.name}
      renderItem={({ item }) => <Row record={item} fresh={item.improved && now - item.at < 7 * 86_400_000} />}
      initialNumToRender={8} windowSize={light ? 5 : 9}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ padding: space.xl, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xxl, gap: space.sm }}
      ListHeaderComponent={
        <View style={{ gap: space.xl, marginBottom: space.xs }}>
          <View style={styles.header}>
            <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/stats'))} />
            <T variant="title">Records</T>
          </View>
          {highlights.length > 0 && (
            <Card style={{ paddingVertical: space.sm }}>
              {highlights.map((h, i) => (
                <Touch key={h.label} accessibilityRole={h.id ? 'button' : undefined} disabled={!h.id} onPress={() => h.id && open(h.id)}
                  style={[styles.highlight, i > 0 && styles.divider]}>
                  <Ionicons name={h.icon} size={24} color={colors.ink} />
                  <View style={{ flex: 1 }}>
                    <T variant="small" color={colors.muted}>{h.label}</T>
                    <T variant="heading">{h.value}</T>
                    <T variant="small" color={colors.muted} numberOfLines={1}>{h.detail}</T>
                  </View>
                  {h.id && <Ionicons name="chevron-forward" size={20} color={colors.muted} />}
                </Touch>
              ))}
            </Card>
          )}
          {list.length > 0 && <T variant="heading">By exercise</T>}
        </View>
      }
      ListEmptyComponent={<T color={colors.muted}>Finish a workout and your best sets show up here.</T>}
    />
  );
}

function Row({ record: r, fresh }: { record: ExerciseRecord; fresh: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const value = r.type === 'time' ? duration(r.seconds) : r.type === 'reps' ? `${r.reps} reps` : `${weight.show(r.kg)} × ${r.reps}`;
  return (
    <Touch accessibilityRole="button" onPress={() => open(r.sessionId)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}>
      <ExercisePhoto name={r.name} />
      <View style={{ flex: 1 }}>
        <T variant="small" color={colors.muted} numberOfLines={1}>{r.name}</T>
        <T variant="heading">{value}</T>
        <T variant="small" color={colors.muted}>{date(r.at)}</T>
      </View>
      {fresh && <View style={styles.badge}><T variant="small" color={colors.onFill}>New</T></View>}
    </Touch>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  highlight: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 84, paddingVertical: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.lg, backgroundColor: colors.surface },
  badge: { paddingHorizontal: space.md, paddingVertical: space.xs, borderRadius: radius.pill, backgroundColor: colors.accent },
}));
