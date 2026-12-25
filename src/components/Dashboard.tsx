import { useMemo, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { number, useWeight } from '@/lib/format';
import { tap } from '@/lib/haptics';
import { isMinor, stepsInWorkout, walkingKcal } from '@/lib/calories';
import { change, highlights, plateau, plateauAdvice, wantsLess, weekSoFar, weeklyAverages, weightPlan, type Compared } from '@/lib/insights';
import { bmi } from '@/lib/nutrition';
import { useSteps } from '@/lib/steps';
import { useStore } from '@/lib/store';
import { useBurn } from '@/lib/use-burn';
import { dayKey, lastDays, muscleNames, recovery, totalsByDay } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { Line } from './Line';
import { Button, T } from './ui';

const versus = (c: Compared) => {
  const percent = change(c);
  if (percent === null) return 'This week';
  return percent === 0 ? 'Same as last week' : `${percent > 0 ? '+' : '−'}${Math.abs(percent)}% vs last week`;
};

/** Key numbers at a glance. Each one opens the screen with the detail. */
export function Dashboard({ now }: { now: number }) {
  const { colors, data } = useTheme();
  const styles = useStyles();
  const sessions = useStore((s) => s.sessions);
  const { kg, cm, weights, target, goal, born } = useStore((s) => s.profile);
  const steps = useSteps();
  const weight = useWeight();
  const real = useBurn(now);

  const { week, days, ready, notes } = useMemo(() => {
    const totals = totalsByDay(sessions);
    const recentDays = lastDays(7, new Date(now));
    // Steps taken during a logged run or walk are already in that workout's calories.
    const counted: Record<string, number> = {};
    for (const s of sessions) if (s.startedAt >= recentDays[0].getTime()) counted[dayKey(s.startedAt)] = (counted[dayKey(s.startedAt)] ?? 0) + stepsInWorkout(s);
    return {
      week: weekSoFar(sessions, now),
      days: recentDays.map((d) => {
        const key = dayKey(d);
        return (totals[key]?.kcal ?? 0) + walkingKcal((steps.days[key] ?? 0) - (counted[key] ?? 0), { kg, cm });
      }),
      ready: Object.keys(muscleNames).length - recovery(sessions, now).filter((r) => r.recovered < 0.9).length,
      notes: highlights(sessions, now),
    };
  }, [sessions, steps, kg, cm, now]);
  const weeks = useMemo(() => weeklyAverages(weights, now, 5), [weights, now]);
  const moved = weeks.length > 1 ? weeks[weeks.length - 1].kg - weeks[0].kg : null;
  const minor = isMinor(born);
  const stuck = useMemo(() => plateau(weights, now, { losing: !minor && wantsLess(kg, target, goal), lowest: bmi(kg, cm).low }), [weights, now, minor, kg, cm, target, goal]);
  const plan = weightPlan(weights, kg, target, now);
  const newest = Object.keys(weights).sort().at(-1);
  const due = target !== null && !plan.reached && (!newest || newest <= dayKey(now - 7 * 86_400_000));
  const today = days[6];

  return (
    <View style={{ gap: space.md }}>
      <T variant="heading">Insights</T>
      <View style={styles.grid}>
        <Tile label="Weight" value={weight.show(kg)} to="/weight"
          detail={plan.reached ? 'Target reached' : plan.left !== null ? `${weight.show(plan.left)} to go` : moved === null ? (minor ? 'Tap to log it' : `BMI ${number(bmi(kg, cm).value, 1)}`)
            : Math.abs(moved) < 0.1 ? 'Steady this month' : `${moved > 0 ? '+' : '−'}${weight.show(Math.abs(moved))} this month`}>
          {weeks.length > 1 && <Line points={weeks.map((w) => w.kg)} at={weeks.map((w) => w.at)} />}
        </Tile>
        <Tile label="Active burn" color={data.kcal} value={`${number(today)} kcal`} to="/stats"
          detail={steps.status === 'connected' ? 'Today, with walking' : 'Today, from workouts'}>
          <Bars values={days} color={data.kcal} />
        </Tile>
        <Tile label="Burned" color={data.kcal} value={`${number(week.kcal.now)} kcal`} detail={versus(week.kcal)} to="/stats" />
        <Tile label="Training time" color={data.minutes} value={`${number(Math.round(week.minutes.now))} min`} detail={versus(week.minutes)} to="/stats" />
        <Tile label="Weight lifted" value={weight.show(Math.round(week.volume.now))} detail={versus(week.volume)} to="/stats" />
        <Tile label="Muscles ready" value={`${ready} of ${Object.keys(muscleNames).length}`} detail="Recovered" to="/recovery" />
        <Tile label="Real daily burn" color={data.kcal} value={real.kcal === null ? 'Not enough logged yet' : `${number(real.kcal)} kcal`} to="/burn"
          detail={real.kcal === null ? 'Log food and weight for two weeks to find it' : 'Everything you burn in a day, from your food and weight'} />
      </View>
      <Button title={due ? 'Time to weigh in' : 'Update weight'} icon="scale-outline" bg={due ? undefined : colors.surface} onPress={() => router.push('/weight')} />
      {stuck !== null && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/weight')} style={({ pressed }) => [styles.note, pressed && { opacity: 0.75 }]}>
          <View style={styles.dot} />
          <View style={{ flex: 1 }}>
            <T variant="label">Your weight has held at {weight.show(stuck)} for two weeks</T>
            <T color={colors.muted}>{plateauAdvice(lastDays(7, new Date(now)).slice(0, 6).map((d) => steps.days[dayKey(d)] ?? 0))}</T>
          </View>
        </Pressable>
      )}
      {notes.map((note) => (
        <View key={note} style={styles.note}>
          <View style={styles.dot} />
          <T style={{ flex: 1 }} color={colors.ink}>{note}</T>
        </View>
      ))}
    </View>
  );
}

function Tile({ label, value, detail, to, color, children }: { color?: string; label: string; value: string; detail: string; to: Href; children?: ReactNode }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}. ${detail}`}
      onPress={() => {
        tap();
        router.navigate(to);
      }}
      style={({ pressed }) => [styles.tile, pressed && { opacity: 0.75 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        {color && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />}
        <T variant="small" color={colors.muted} numberOfLines={1} style={{ flex: 1 }}>{label}</T>
      </View>
      <T variant="heading" numberOfLines={1} adjustsFontSizeToFit>{value}</T>
      {children}
      <T variant="small" color={colors.muted} numberOfLines={2}>{detail}</T>
    </Pressable>
  );
}

function Bars({ values, color }: { values: number[]; color: string }) {
  const { colors } = useTheme();
  const max = Math.max(...values, 1);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 32 }}>
      {values.map((v, i) => (
        <View key={i} style={{ flex: 1, height: Math.max(3, (v / max) * 32), borderRadius: 3, backgroundColor: i === values.length - 1 ? color : colors.sunken }} />
      ))}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  tile: { flexGrow: 1, flexBasis: '47%', minWidth: 0, gap: space.xs, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.surface },
  note: { flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.surface },
  dot: { width: 10, height: 10, borderRadius: 5, marginTop: 7, backgroundColor: colors.accent },
}));
