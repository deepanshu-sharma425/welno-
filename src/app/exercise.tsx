import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExerciseMotion } from '@/components/ExercisePhoto';
import { TrendChart } from '@/components/TrendChart';
import { HeatBody } from '@/components/HeatBody';
import { Button, Card, IconButton, Screen, T } from '@/components/ui';
import { defaultTarget, exerciseIndex, findExercise } from '@/data/routines';
import { describeSet, shortDate, useWeight } from '@/lib/format';
import { success } from '@/lib/haptics';
import { lastTime, maxHistory } from '@/lib/records';
import { toggleExercise, useStore } from '@/lib/store';
import { muscleNames, type Heat } from '@/lib/training';
import { makeStyles, space, useTheme } from '@/theme';

type HowTo = [level: string, steps: string[]];
let library: HowTo[] | null = null;

/** How to do one exercise. Opened from the exercise list (`to` set) it can also be added from here. */
export default function ExerciseScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { name = '', to } = useLocalSearchParams<{ name: string; to?: string }>();
  const target = to === 'routine' || to === 'workout' ? to : null;
  const exercise = findExercise(name);
  const items = useStore((s) => (target === 'routine' ? s.draft?.items : target === 'workout' ? s.active?.exercises : undefined));
  const entry = items?.find((i) => i.name === name);
  const logged = !!entry && Array.isArray(entry.sets) && entry.sets.length > 0;

  const [guide, setGuide] = useState(library);
  useEffect(() => {
    if (library) return;
    let current = true;
    void import('@/data/how-to.json').then(({ default: rows }) => {
      library = rows as unknown as HowTo[];
      if (current) setGuide(library);
    });
    return () => {
      current = false;
    };
  }, []);

  const heat = useMemo<Heat>(() => Object.fromEntries([
    ...(exercise?.secondary ?? []).map((m) => [m, 0.35]), ...(exercise?.primary ?? []).map((m) => [m, 0.85]),
  ]), [exercise]);
  if (!exercise) return <Redirect href="/workouts" />;
  const [level, steps] = guide?.[exerciseIndex(name)] ?? ['', null];
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/workouts'));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen bottomInset={!target}>
        <IconButton name="arrow-back" label="Go back" onPress={goBack} />
        <ExerciseMotion name={name} />
        <View style={{ gap: space.xs }}>
          <T variant="title">{name}</T>
          <T color={colors.muted}>{[exercise.equipment, level && level[0].toUpperCase() + level.slice(1)].filter(Boolean).join(', ')}</T>
        </View>
        <Progress name={name} />
        <View style={{ gap: space.lg }}>
          <T variant="heading">How to do it</T>
          {steps?.map((step, i) => (
            <View key={i} style={styles.step}>
              <T variant="heading" color={colors.muted} style={styles.number}>{i + 1}</T>
              <T style={{ flex: 1 }}>{step}</T>
            </View>
          ))}
          {steps?.length === 0 && <T color={colors.muted}>There are no written steps for this one yet.</T>}
        </View>
        <Card style={{ gap: space.lg }}>
          <View>
            <T variant="heading">Muscles worked</T>
            <T variant="small" color={colors.muted}>{exercise.primary.map((m) => muscleNames[m]).join(', ')}</T>
            {exercise.secondary.length > 0 && (
              <T variant="small" color={colors.muted}>Also: {exercise.secondary.map((m) => muscleNames[m]).join(', ')}</T>
            )}
          </View>
          <HeatBody heat={heat} />
        </Card>
      </Screen>
      {target && items && (
        <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
          <Button
            title={logged ? 'Already has logged sets' : entry ? `Remove from ${target}` : `Add to ${target}`} icon={entry ? undefined : 'checkmark'}
            disabled={logged} bg={entry ? colors.surface : undefined}
            onPress={() => {
              success();
              toggleExercise(target, { name, ...defaultTarget(exercise) });
              if (!entry) goBack();
            }}
          />
        </View>
      )}
    </View>
  );
}

/** What this person did last time, and how their strength in it has changed. */
function Progress({ name }: { name: string }) {
  const { colors } = useTheme();
  const weight = useWeight();
  const sessions = useStore((s) => s.sessions);
  const last = useMemo(() => lastTime(name, sessions), [name, sessions]);
  const maxes = useMemo(() => maxHistory(name, sessions).map((m) => ({ at: m.at, value: m.max })), [name, sessions]);
  if (!last) return null;
  return (
    <Card style={{ gap: space.lg }}>
      <T variant="heading">Your progress</T>
      {maxes.length > 1 && <TrendChart points={maxes} show={weight.show} caption={(p) => `Estimated one-rep max, ${shortDate(p.at)}`} />}
      {maxes.length === 1 && <T>Estimated one-rep max: {weight.show(maxes[0].value)}. Do it again to see a chart.</T>}
      <View>
        <T variant="small" color={colors.muted}>Last time: {shortDate(last.at)}</T>
        {last.log.sets.map((s, i) => <T key={i}>{i + 1}. {describeSet(s, weight.show)}</T>)}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  step: { flexDirection: 'row', gap: space.md },
  number: { width: 28 },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md, backgroundColor: colors.bg },
}));
