import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useNow } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import { dayKey, gymWeek } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { Card, T, Touch } from './ui';

const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

function useStreak() {
  const sessions = useStore((s) => s.sessions);
  const target = useStore((s) => s.profile.gymDays);
  const todayKey = dayKey(useNow(60_000));
  const week = useMemo(() => gymWeek(sessions, target, new Date(`${todayKey}T12:00`)), [sessions, target, todayKey]);
  return { week, target };
}

/** The streak in a few words, for the corner of a screen. Before there is one, it counts this week's days instead. */
export function StreakBadge() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { week: { weeks, done }, target } = useStreak();
  const text = weeks ? `${weeks} ${weeks === 1 ? 'week' : 'weeks'}` : `${done} of ${target} ${target === 1 ? 'day' : 'days'}`;
  return (
    <Touch accessibilityLabel={weeks ? `Streak: ${text}. Open records` : `No streak yet, ${text} this week. Open records`}
      onPress={() => router.push('/records')} style={({ pressed }) => [styles.badge, pressed && { opacity: 0.75 }]}>
      <Ionicons name={weeks ? 'flame' : 'flame-outline'} size={22} color={weeks ? colors.accent : colors.muted} />
      <T variant="label">{text}</T>
    </Touch>
  );
}

export function StreakCard() {
  const { colors } = useTheme();
  const dots = useStyles();
  const { week, target } = useStreak();
  const left = target - week.done;

  return (
    <Card style={{ gap: space.lg }}>
      <View style={styles.row}>
        <View style={{ flex: 1 }}>
          <T variant="small" color={colors.muted}>Streak</T>
          <T variant="title">{week.weeks} {week.weeks === 1 ? 'week' : 'weeks'}</T>
        </View>
        <T variant="label">{week.done} of {target} {target === 1 ? 'day' : 'days'}</T>
      </View>
      <View style={styles.row} accessible accessibilityLabel={`Trained on ${week.done} of ${target} planned days this week`}>
        {letters.map((letter, i) => (
          <View key={i} style={styles.day}>
            <View style={[dots.dot, week.days[i] && dots.trained, i === week.today && dots.today]} />
            <T variant="small" color={i === week.today ? colors.ink : colors.muted}>{letter}</T>
          </View>
        ))}
      </View>
      <T color={colors.muted}>
        {left <= 0 ? 'This week’s target is done. Anything more is a bonus.'
          : `${left} more ${left === 1 ? 'day' : 'days'} by Sunday ${week.weeks ? 'keeps your streak going' : 'starts your streak'}.`}
      </T>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 46, paddingLeft: space.md, paddingRight: space.lg, borderRadius: radius.pill, backgroundColor: colors.surface },
  dot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.bg, borderWidth: 2, borderColor: colors.bg },
  trained: { backgroundColor: colors.accent, borderColor: colors.accent },
  today: { borderColor: colors.ink },
}));
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  day: { flex: 1, alignItems: 'center', gap: space.xs },
});
