import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisePhoto } from '@/components/ExercisePhoto';
import { Button, Card, IconButton, Screen, Stepper, T } from '@/components/ui';
import { minutesFor, type RoutineItem } from '@/data/routines';
import { sync } from '@/lib/api';
import { fonts } from '@/lib/fonts';
import { duration, useWeight } from '@/lib/format';
import { remove, success } from '@/lib/haptics';
import { deleteRoutine, saveDraft, set, useStore } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/theme';

export default function RoutineScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const weight = useWeight();
  const draft = useStore((s) => s.draft);
  const saved = useStore((s) => s.routines).some((r) => r.id === draft?.id);
  const [confirming, setConfirming] = useState(false);
  const [leaving, setLeaving] = useState(false);
  if (!draft) return leaving ? null : <Redirect href="/workouts" />;

  const update = (name: string, patch: Partial<RoutineItem>) =>
    set({ draft: { ...draft, items: draft.items.map((i) => (i.name === name ? { ...i, ...patch } : i)) } });
  const leave = (action: () => void) => {
    setLeaving(true);
    router.dismissTo('/workouts');
    action();
    void sync();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen>
        <View style={styles.header}>
          <IconButton name="close" label="Close without saving" onPress={() => leave(() => set({ draft: null }))} />
          <T variant="heading" style={{ flex: 1 }}>{saved ? 'Edit routine' : 'New routine'}</T>
          {draft.items.length > 0 && <T color={colors.muted}>{minutesFor(draft)} min</T>}
        </View>
        <TextInput
          value={draft.title} onChangeText={(title) => set({ draft: { ...draft, title } })} maxLength={40}
          placeholder="Routine name" accessibilityLabel="Routine name" placeholderTextColor={colors.muted} style={styles.input}
        />
        {draft.items.map((i) => (
          <Card key={i.name} style={{ gap: space.sm }}>
            <View style={styles.header}>
              <ExercisePhoto name={i.name} />
              <T variant="label" style={{ flex: 1 }}>{i.name}</T>
              <IconButton name="trash-outline" label={`Remove ${i.name}`} bg={colors.bg}
                onPress={() => {
                  remove();
                  set({ draft: { ...draft, items: draft.items.filter((x) => x.name !== i.name) } });
                }} />
            </View>
            <Stepper label="Sets" value={String(i.sets)} atMin={i.sets <= 1}
              onStep={(d) => update(i.name, { sets: Math.max(1, i.sets + d) })} />
            {i.seconds ? (
              <Stepper label="Time" value={duration(i.seconds)} atMin={i.seconds <= 15}
                onStep={(d) => update(i.name, { seconds: Math.max(15, i.seconds + d * (i.seconds >= 300 ? 60 : 15)) })} />
            ) : (
              <>
                <Stepper label="Reps" value={String(i.reps)} atMin={i.reps <= 1}
                  onStep={(d) => update(i.name, { reps: Math.max(1, i.reps + d) })} />
                <Stepper label="Weight" value={i.kg ? weight.show(i.kg) : 'Body'} atMin={i.kg <= 0}
                  onStep={(d) => update(i.name, { kg: weight.step(i.kg, d) })} />
              </>
            )}
          </Card>
        ))}
        <Button title="Add exercises" icon="add" bg={colors.surface} onPress={() => router.push('/exercises?to=routine')} />
        {saved && (
          <Button title={confirming ? 'Tap again to delete' : 'Delete routine'} bg={colors.sunken}
            onPress={() => {
              remove();
              if (confirming) leave(() => deleteRoutine(draft.id));
              else setConfirming(true);
            }} />
        )}
      </Screen>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.md }]}>
        <Button title="Save routine" disabled={!draft.title.trim() || !draft.items.length} onPress={() => {
          success();
          leave(saveDraft);
        }} />
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  input: {
    height: 60, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: space.lg,
    ...fonts.semibold, fontSize: 18, color: colors.ink,
  },
  footer: { paddingHorizontal: space.xl, paddingTop: space.md, backgroundColor: colors.bg },
}));
