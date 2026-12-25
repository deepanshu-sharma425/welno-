import { memo, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { syncSoon } from '@/lib/api';
import { describePart, describeSet, duration, shortDate, useWeight } from '@/lib/format';
import { celebrate, complete, remove, success, tap } from '@/lib/haptics';
import { activeKcal, hasIncline, hasPace, speedOf } from '@/lib/calories';
import { isPair } from '@/lib/moves';
import { nextStep, suggestPart, withTime } from '@/lib/progression';
import { bestsIn, lastTime, recordsBySet, type SetRecord } from '@/lib/records';
import { logDrop, logSet, removeExercise, undoSet, useStore } from '@/lib/store';
import { nextDrop, type ExerciseLog, type Muscle, type Part } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { ExercisePhoto } from './ExercisePhoto';
import { SorePrompt } from './RateMuscle';
import { Button, IconButton, Stepper, T } from './ui';

const same = (a: Part, b: Part) => a.reps === b.reps && a.kg === b.kg && a.seconds === b.seconds && a.km === b.km && a.incline === b.incline;

export const ExerciseCard = memo(function ExerciseCard({ exercise, open, sore, onToggle, onRecord }: {
  exercise: ExerciseLog; open: boolean; /** The muscle to ask about soreness, if this is the place to. */ sore?: Muscle; onToggle: (name: string) => void; onRecord: (record: SetRecord & { name: string }) => void;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { name, sets, target } = exercise;
  const weight = useWeight();
  const sessions = useStore((s) => s.sessions);
  const last = useMemo(() => lastTime(name, sessions), [name, sessions]);
  const bests = useMemo(() => bestsIn(name, sessions), [name, sessions]);
  const records = useMemo(() => recordsBySet(sets, bests), [sets, bests]);
  const suggestion = (i: number) => suggestPart(i, target, last?.log ?? null, (kg) => weight.step(kg, 1));

  const [part, setPart] = useState(() => suggestion(sets.length));
  /** The full-weight values to return to after a drop. */
  const [dropFrom, setDropFrom] = useState<Part | null>(null);
  const timed = target.seconds > 0;
  const allDone = sets.length >= target.sets;
  const secondStep = part.seconds >= 300 ? 60 : 15;

  const add = (parts: Part[]) => {
    const record = logSet(name, parts);
    if (record) {
      celebrate();
      onRecord({ name, ...record });
    } else if (sets.length + 1 === target.sets) complete();
    else success();
    syncSoon();
  };
  const log = () => {
    if (dropFrom) {
      success();
      logDrop(name, part);
      setPart(dropFrom);
      setDropFrom(null);
      syncSoon();
      return;
    }
    add([part]);
    // Follow the suggestions until someone picks their own numbers, then keep those.
    if (same(part, suggestion(sets.length))) setPart(suggestion(sets.length + 1));
  };
  const startDrop = () => {
    const before = sets.at(-1)?.parts.at(-1);
    if (!before) return;
    setDropFrom(part);
    setPart(nextDrop(before));
  };
  const cancelDrop = () => {
    if (dropFrom) setPart(dropFrom);
    setDropFrom(null);
  };

  return (
    <View style={styles.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.head}
        onPress={() => {
          tap();
          onToggle(name);
        }}>
        <ExercisePhoto name={name} done={allDone} />
        <View style={{ flex: 1 }}>
          <T variant="label" color={colors.onPanel}>{name}</T>
          <T variant="small" color={colors.onPanelMuted}>{sets.length} of {target.sets} sets</T>
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color={colors.onPanelMuted} />
      </Pressable>

      {open && (
        <View style={styles.body}>
          {sore && <SorePrompt muscle={sore} />}
          <Button title="How to do it" icon="help-circle-outline" bg={colors.panel} color={colors.onPanel} style={styles.action}
            onPress={() => router.push({ pathname: '/exercise', params: { name } })} />
          {last && <Advice last={last.log} at={last.at} first={suggestion(0)} target={target} />}
          <View>
            {Array.from({ length: Math.max(target.sets, sets.length) }, (_, i) => {
              const done = sets[i];
              const before = last?.log.sets[i];
              const planned = suggestion(i);
              return (
                <View key={i} style={[styles.set, i > 0 && styles.divider]}>
                  <T variant="label" color={colors.onPanelMuted} style={{ width: 20 }}>{i + 1}</T>
                  <View style={{ flex: 1 }}>
                    {done && <T variant="label" color={colors.onPanel}>{describeSet(done, weight)}</T>}
                    {(before || !done) && (
                      <T variant="small" color={colors.onPanelMuted}>
                        {before ? `Last time ${describeSet(before, weight)}` : `Plan ${describePart(planned, weight)}`}
                      </T>
                    )}
                  </View>
                  {records[i] && <Ionicons name="trophy" size={20} color={colors.accent} accessibilityLabel="New record" />}
                  {i === sets.length - 1 && !dropFrom && (
                    <IconButton name="arrow-undo" label="Undo last set" bg={colors.panel} color={colors.onPanel} onPress={() => {
                      remove();
                      undoSet(name);
                      syncSoon();
                    }} />
                  )}
                  {i === sets.length && !dropFrom && (
                    <Button title={before ? 'Repeat' : 'Done'} bg={colors.panel} color={colors.onPanel} style={styles.repeat}
                      onPress={() => add(before?.parts ?? [planned])} />
                  )}
                </View>
              );
            })}
          </View>
          {timed ? (
            <>
              <Stepper dark label="Time" value={duration(part.seconds)} atMin={part.seconds <= 15}
                onStep={(d) => setPart((p) => withTime(p, Math.max(15, p.seconds + d * secondStep)))} />
              {hasPace(exercise) && <Pace exercise={exercise} part={part} onChange={setPart} />}
            </>
          ) : (
            <>
              <Stepper dark label={isPair(name) ? 'Weight in each hand' : 'Weight'} value={part.kg ? weight.show(part.kg) : 'Body'} atMin={part.kg <= 0}
                onStep={(d) => setPart((p) => ({ ...p, kg: weight.step(p.kg, d) }))} />
              <Stepper dark label="Reps" value={String(part.reps)} atMin={part.reps <= 1}
                onStep={(d) => setPart((p) => ({ ...p, reps: Math.max(1, p.reps + d) }))} />
            </>
          )}
          <View style={styles.actions}>
            <Button title={dropFrom ? 'Log drop' : 'Log set'} onPress={log} bg={dropFrom ? colors.accent : colors.onPanel} color={colors.onFill} style={styles.action} />
            {dropFrom ? (
              <Button title="Cancel" onPress={cancelDrop} bg={colors.panel} color={colors.onPanel} style={styles.action} />
            ) : sets.length === 0 ? (
              <Button title="Remove" onPress={() => removeExercise(name)} bg={colors.panel} color={colors.onPanel} style={styles.action} />
            ) : !timed && (
              <Button title="Drop set" onPress={startDrop} bg={colors.panel} color={colors.onPanel} style={styles.action} />
            )}
          </View>
        </View>
      )}
    </View>
  );
});

/** Speed and slope for a walk or run. With them, and body weight, the calories no longer depend on a guess at the effort. */
function Pace({ exercise, part, onChange }: { exercise: ExerciseLog; part: Part; onChange: (change: (p: Part) => Part) => void }) {
  const { colors } = useTheme();
  const weight = useWeight();
  const kg = useStore((s) => s.profile.kg);
  const cm = useStore((s) => s.profile.cm);
  const kmh = speedOf(part);
  const incline = part.incline ?? 0;
  const start = /^walking/i.test(exercise.name) ? 5 : 8;
  const kcal = kmh ? activeKcal({ exercises: [{ ...exercise, sets: [{ parts: [part] }] }], seconds: part.seconds, effort: 6 }, { kg, cm }) : 0;
  return (
    <>
      <Stepper dark label="Speed" value={kmh ? weight.speed(kmh) : 'Not set'} atMin={!kmh}
        onStep={(d) => onChange((p) => {
          const next = speedOf(p) ? weight.speedStep(speedOf(p), d) : weight.speedStep(start, 0);
          const { km: _, incline: slope, ...rest } = p;
          // Below a slow stroll means "not set" again.
          return next < 1.5 ? rest : { ...rest, km: (Math.min(next, 25) * p.seconds) / 3600, ...(slope && { incline: slope }) };
        })} />
      {kmh > 0 && hasIncline(exercise.name) && (
        <Stepper dark label="Incline" value={`${incline}%`} atMin={incline <= 0}
          onStep={(d) => onChange((p) => ({ ...p, incline: Math.min(Math.max((p.incline ?? 0) + d, 0), 30) }))} />
      )}
      <T variant="small" color={colors.onPanelMuted}>
        {kmh ? `${weight.distance(part.km ?? 0)}. Burns about ${kcal} kcal at your weight of ${weight.show(kg)}.`
          : 'Set your speed and the calories come from it and your weight, not from how hard it felt.'}
      </T>
    </>
  );
}

/** What last time means for today, in one line. */
function Advice({ last, at, first, target }: { last: ExerciseLog; at: number; first: Part; target: Part }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const step = nextStep(last);
  const top = last.sets[0].parts[0];
  let text = '';
  if (last.kind !== 'reps') text = '';
  else if (top.kg > 0 && first.kg < top.kg) text = `Your plan now has ${target.reps} reps, so start lighter at ${weight.show(first.kg)}.`;
  else if (step?.kind === 'weight') text = `You hit every rep, so go up to ${weight.show(first.kg)} today.`;
  else if (step?.kind === 'reps') text = `You hit every rep, so try ${first.reps} today.`;
  else if (step?.kind === 'time') text = `You held every set, so try ${duration(first.seconds)} today.`;
  else if (top.kg > 0) text = `Stay at ${weight.show(top.kg)} until all ${last.target.sets} sets reach ${last.target.reps} reps.`;
  return (
    <View style={styles.advice}>
      {step && <Ionicons name="trending-up" size={22} color={colors.accent} />}
      <View style={{ flex: 1 }}>
        <T variant="small" color={colors.onPanelMuted}>Last time: {shortDate(at)}</T>
        {text !== '' && <T color={colors.onPanel}>{text}</T>}
      </View>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  card: { backgroundColor: colors.panelRaised, borderRadius: radius.md },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, minHeight: 64 },
  body: { paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.md },
  advice: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  set: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 58, paddingVertical: space.xs },
  divider: { borderTopWidth: 1, borderTopColor: colors.panel },
  repeat: { minHeight: 46, paddingHorizontal: space.lg },
  actions: { flexDirection: 'row', gap: space.sm },
  action: { flex: 1, minHeight: 48, paddingHorizontal: space.sm },
}));
