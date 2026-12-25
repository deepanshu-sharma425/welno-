import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisePhoto } from '@/components/ExercisePhoto';
import { Button, Card, Chip, IconButton, Screen, Segments, T } from '@/components/ui';
import { findExercise, minutesFor } from '@/data/routines';
import { gear as allGear, type Gear } from '@/data/staples';
import { sync } from '@/lib/api';
import { duration, useWeight } from '@/lib/format';
import { generate, pickable, readyMuscles, swap, titleFor, type Built } from '@/lib/generate';
import { success } from '@/lib/haptics';
import { keepRoutine, saveProfile, startBuilt, useStore } from '@/lib/store';
import { muscleNames, muscleStatus, type Muscle } from '@/lib/training';
import { makeStyles, space, useTheme } from '@/theme';

const lengths = ['20', '30', '45', '60', '75'] as const;
const ways = ['Recovered muscles', 'I’ll pick'] as const;

/** Builds a workout from the time, equipment and recovered muscles someone has today. */
export default function GenerateScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const weight = useWeight();
  const sessions = useStore((s) => s.sessions);
  const active = useStore((s) => s.active);
  const { gear, minutes, goal } = useStore((s) => s.profile);
  const [now] = useState(() => Date.now());
  const [picking, setPicking] = useState(false);
  const [muscles, setMuscles] = useState<Muscle[]>([]);
  const [seed, setSeed] = useState(0);

  const status = useMemo(() => muscleStatus(sessions, now), [sessions, now]);
  const ready = useMemo(() => readyMuscles(status), [status]);
  const wish = useMemo(() => ({ minutes, gear, muscles: picking ? muscles : null, goal, seed }), [minutes, gear, picking, muscles, goal, seed]);
  const built = useMemo(() => generate(wish, sessions, findExercise, now), [wish, sessions, now]);
  // Swaps belong to the workout they were made in. Any new one starts clean.
  const [edit, setEdit] = useState<{ of: Built[]; items: Built[] } | null>(null);
  const [kept, setKept] = useState<Built[] | null>(null);
  const items = edit?.of === built ? edit.items : built;
  const title = titleFor(items, findExercise);
  const recovered = (m: Muscle) => Math.floor((status.find((s) => s.muscle === m)?.recovered ?? 1) * 100);

  const toggleGear = (g: Gear) => saveProfile({ gear: gear.includes(g) ? gear.filter((x) => x !== g) : [...gear, g] });
  const leave = () => {
    void sync();
    if (router.canGoBack()) router.back();
    else router.replace('/workouts');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen>
        <View style={styles.header}>
          <IconButton name="arrow-back" label="Go back" onPress={leave} />
          <T variant="title" style={{ flex: 1 }}>Build a workout</T>
        </View>

        <View style={styles.section}>
          <T variant="heading">Minutes</T>
          <Segments options={lengths} value={lengths.find((l) => Number(l) === minutes) ?? null} onChange={(l) => saveProfile({ minutes: Number(l) })} />
        </View>

        <View style={styles.section}>
          <T variant="heading">Equipment</T>
          <View style={styles.chips}>
            {allGear.map((g) => <Chip key={g} label={g} selected={gear.includes(g)} onPress={() => toggleGear(g)} />)}
          </View>
          {gear.length === 0 && <T variant="small" color={colors.muted}>Nothing ticked, so it’s all bodyweight.</T>}
        </View>

        <View style={styles.section}>
          <T variant="heading">Muscles</T>
          <Segments options={ways} value={ways[picking ? 1 : 0]} onChange={(w) => setPicking(w === ways[1])} />
          {picking ? (
            <View style={styles.chips}>
              {pickable.map((m) => (
                <Chip key={m} label={recovered(m) < 100 ? `${muscleNames[m]} ${recovered(m)}%` : muscleNames[m]} selected={muscles.includes(m)}
                  onPress={() => setMuscles(muscles.includes(m) ? muscles.filter((x) => x !== m) : [...muscles, m])} />
              ))}
            </View>
          ) : ready.length > 0 && <T color={colors.muted}>Ready: {ready.map((m) => muscleNames[m]).join(', ').toLowerCase()}.</T>}
        </View>

        {items.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.header}>
              <View style={{ flex: 1 }}>
                <T variant="heading">{title}</T>
                <T variant="small" color={colors.muted}>{minutesFor({ items }, goal)} min, {items.length} {items.length === 1 ? 'exercise' : 'exercises'}, for your goal: {goal.toLowerCase()}</T>
              </View>
              <IconButton name="shuffle" label="Mix it up" onPress={() => setSeed(seed + 1)} />
            </View>
            <Card style={{ paddingVertical: space.sm }}>
              {items.map((item, i) => {
                const other = swap(items, item.name, wish, sessions, findExercise);
                return (
                  <View key={item.name} style={[styles.row, i > 0 && styles.divider]}>
                    <Pressable accessibilityRole="button" accessibilityLabel={`How to do ${item.name}`} style={styles.open}
                      onPress={() => router.push({ pathname: '/exercise', params: { name: item.name } })}>
                      <ExercisePhoto name={item.name} />
                      <View style={{ flex: 1 }}>
                        <T variant="label" numberOfLines={2}>{item.name}</T>
                        <T variant="small" color={colors.muted}>
                          {item.sets} × {item.seconds ? duration(item.seconds) : `${item.reps} reps`}{item.kg ? `, ${weight.show(item.kg)}` : ''}
                        </T>
                      </View>
                    </Pressable>
                    <IconButton name="swap-horizontal" label={`Swap ${item.name}`} bg={colors.bg} disabled={!other} onPress={() => other && setEdit({ of: built, items: other })} />
                  </View>
                );
              })}
            </Card>
            <Button title={kept === items ? 'Saved to your routines' : 'Save as a routine'} icon={kept === items ? 'checkmark' : 'bookmark-outline'} bg={colors.surface} disabled={kept === items}
              onPress={() => {
                success();
                keepRoutine(title, items);
                setKept(items);
                void sync();
              }} />
          </View>
        ) : (
          <Card style={{ gap: space.sm }}>
            <T variant="heading">{picking ? (muscles.length ? 'Nothing fits' : 'Pick a muscle') : 'Take a rest day'}</T>
            <T color={colors.muted}>
              {picking ? (muscles.length ? 'None of these can be trained with the equipment you ticked. Add some, or pick other muscles.' : 'Choose one or more above. The percentages show how recovered each one is.')
                : 'Everything is still recovering. If you want to train anyway, pick the muscles yourself.'}
            </T>
          </Card>
        )}
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button title={active ? `Resume ${active.title}` : 'Start workout'} icon="play" disabled={!active && !items.length} onPress={() => {
          if (!active) startBuilt(title, items);
          void sync();
          router.replace('/session');
        }} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  section: { gap: space.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  open: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md, backgroundColor: colors.bg },
}));
