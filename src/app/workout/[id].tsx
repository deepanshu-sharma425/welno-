import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisePhoto } from '@/components/ExercisePhoto';
import { categoryColor } from '@/components/rows';
import { Button, Card, IconButton, Screen, T, Touch } from '@/components/ui';
import { builtIn, categoryFor, categoryIcon, minutesFor, toLog } from '@/data/routines';
import { plannedKcal } from '@/lib/calories';
import { duration, useWeight } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { editRoutine, planFor, startWorkout, useStore } from '@/lib/store';
import { muscleNames } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';

export default function WorkoutDetailScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const weight = useWeight();
  const profile = useStore((s) => s.profile);
  const { goal } = profile;
  const active = useStore((s) => s.active);
  const sessions = useStore((s) => s.sessions);
  const now = useNow(60_000);
  const custom = useStore((s) => s.routines).find((r) => r.id === id);
  const plan = custom ?? builtIn.find((r) => r.id === id);
  if (!plan) return <Redirect href="/workouts" />;

  const { routine, changes } = planFor(plan, goal, sessions, now);
  const category = categoryFor(routine);
  const minutes = minutesFor(routine, goal);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen>
        <View style={styles.bar}>
          <IconButton name="arrow-back" label="Go back"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/workouts'))} />
          {custom && (
            <IconButton name="create-outline" label="Edit routine" onPress={() => {
              editRoutine(custom);
              router.push('/routine');
            }} />
          )}
        </View>
        <View style={[styles.banner, { backgroundColor: colors[categoryColor[category]] }]}>
          <Ionicons name={categoryIcon[category]} size={130} color={colors.onFill} style={styles.art} />
          <T variant="title" color={colors.onFill} style={{ maxWidth: '70%' }}>{routine.title}</T>
        </View>
        <T>{routine.summary}{!custom && category === 'Strength' ? ` Sets and weights are for your goal: ${goal.toLowerCase()}.` : ''}</T>
        <View style={styles.bar}>
          <Fact value={`${minutes} min`} label="Duration" />
          <Fact value={`${plannedKcal(routine.items.map(toLog), goal, profile)} kcal`} label="Estimated burn" />
          <Fact value={category} label="Type" />
        </View>
        {changes.length > 0 && (
          <Card style={{ gap: space.xs }}>
            <T variant="label">Adjusted from your ratings</T>
            {changes.map((c) => <T key={c.muscle} color={colors.muted}>{muscleNames[c.muscle]}: one {c.by > 0 ? 'more set' : 'set fewer'} of {c.exercise}</T>)}
          </Card>
        )}
        <Card style={{ paddingVertical: space.sm }}>
          {routine.items.map((e, i) => (
            <Touch key={e.name} accessibilityRole="button" accessibilityLabel={`How to do ${e.name}`} style={[styles.exercise, i > 0 && styles.divider]}
              onPress={() => router.push({ pathname: '/exercise', params: { name: e.name } })}>
              <ExercisePhoto name={e.name} />
              <View style={{ flex: 1, gap: 2 }}>
                <T variant="label">{e.name}</T>
                <T variant="small" color={colors.muted}>
                  {e.sets} × {e.seconds ? duration(e.seconds) : `${e.reps} reps`}{e.kg ? `, ${weight.show(e.kg)}` : ''}
                </T>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.muted} />
            </Touch>
          ))}
        </Card>
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button
          title={active ? `Resume ${active.title}` : 'Start workout'}
          icon="play"
          onPress={() => {
            if (!active) startWorkout(plan);
            router.push('/session');
          }}
        />
      </View>
    </View>
  );
}

const Fact = ({ value, label }: { value: string; label: string }) => {
  const { colors } = useTheme();
  return (
    <View>
      <T variant="label">{value}</T>
      <T variant="small" color={colors.muted}>{label}</T>
    </View>
  );
};

const useStyles = makeStyles(({ colors }) => ({
  bar: { flexDirection: 'row', justifyContent: 'space-between' },
  banner: { height: 200, borderRadius: radius.lg, padding: space.xl, justifyContent: 'flex-end', overflow: 'hidden' },
  art: { position: 'absolute', right: -10, top: 14 },
  exercise: { flexDirection: 'row', alignItems: 'center', paddingVertical: space.md, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md, backgroundColor: colors.bg },
}));
