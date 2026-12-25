import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { BarChart } from '@/components/BarChart';
import { OverTime, views } from '@/components/OverTime';
import { StepsCard, WalkingNote } from '@/components/StepsCard';
import { TrendChart } from '@/components/TrendChart';
import { Button, Card, Screen, Segments, T } from '@/components/ui';
import { number, shortDate, useWeight } from '@/lib/format';
import { tap } from '@/lib/haptics';
import { stepsKm, walkingByDay } from '@/lib/calories';
import { useNow } from '@/lib/hooks';
import { maxHistory } from '@/lib/records';
import { useSteps } from '@/lib/steps';
import { useStore } from '@/lib/store';
import { dayKey, lastDays, personalBests, totalsByDay } from '@/lib/training';
import { makeStyles, space, useTheme } from '@/theme';

const series = { Calories: 'kcal', Minutes: 'minutes', Steps: 'steps' } as const;
const units = { Calories: 'kcal', Minutes: 'min', Steps: 'steps' };
type Metric = keyof typeof units;
const metrics = Object.keys(units) as Metric[];

export default function StatsScreen() {
  const { colors, data } = useTheme();
  const styles = useStyles();
  const sessions = useStore((s) => s.sessions);
  const steps = useSteps();
  const todayKey = dayKey(useNow(60_000));
  const profile = useStore((s) => s.profile);
  const weight = useWeight();
  const { show } = useLocalSearchParams<{ show?: string }>();
  const [metric, setMetric] = useState<Metric>('Calories');
  const [selected, setSelected] = useState(6);

  const days = useMemo(() => lastDays(7, new Date(`${todayKey}T12:00`)), [todayKey]);
  const totals = useMemo(() => totalsByDay(sessions), [sessions]);
  const values = days.map((d) => {
    const key = dayKey(d);
    if (metric === 'Steps') return steps.days[key] ?? 0;
    return Math.round((metric === 'Calories' ? totals[key]?.kcal : totals[key]?.minutes) ?? 0);
  });
  const walked = useMemo(() => walkingByDay(steps.days, sessions, profile), [steps, sessions, profile]);
  const unit = units[metric];
  const total = values.reduce((a, b) => a + b, 0);
  const best = days[values.indexOf(Math.max(...values))];
  const rows = [
    ['Daily average', `${number(Math.round(total / 7))} ${unit}`],
    ['Seven-day total', `${number(total)} ${unit}`],
    ['Best day', total ? best.toLocaleDateString('en', { weekday: 'long' }) : 'None yet'],
  ];

  return (
    <Screen>
      <T variant="title">Stats</T>
      <OverTime view={views.find((v) => v === show) ?? 'Weight'} onView={(v) => router.setParams({ show: v })} at={new Date(`${todayKey}T23:59`).getTime()} />
      <T variant="heading">Last 7 days</T>
      <Segments options={metrics} value={metric} onChange={setMetric} />
      {metric === 'Steps' && steps.status !== 'connected' ? <StepsCard /> : (
        <>
          <Card style={{ gap: space.xl }}>
            <View>
              <T variant="small" color={colors.muted}>
                {days[selected].toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}
              </T>
              <T variant="display">
                {number(values[selected])}<T color={colors.muted}> {unit}</T>
              </T>
              {metric === 'Steps' && (
                <T color={colors.muted}>
                  {weight.distance(Math.round(stepsKm(values[selected], profile.cm) * 10) / 10)}, about {number(walked[dayKey(days[selected])] ?? 0)} kcal of walking
                </T>
              )}
            </View>
            <BarChart color={data[series[metric]]} selected={selected} onSelect={setSelected} bars={days.map((d, i) => ({
              label: d.toLocaleDateString('en', { weekday: 'short' }), value: values[i],
              description: `${d.toLocaleDateString('en', { weekday: 'long' })}, ${number(values[i])} ${unit}`,
            }))} />
            {metric === 'Steps' && <WalkingNote />}
          </Card>
          <Card style={{ paddingVertical: space.sm }}>
            {rows.map(([label, value], i) => (
              <View key={label} style={[styles.row, i > 0 && styles.divider]}>
                <T color={colors.muted} style={{ flex: 1 }}>{label}</T>
                <T variant="label">{value}</T>
              </View>
            ))}
          </Card>
        </>
      )}
      <Button title="See your progress in 3D" icon="cube" onPress={() => router.push('/progress')} />
      <Button title="Personal records" icon="trophy" bg={colors.surface} onPress={() => router.push('/records')} />
      <Strength />
    </Screen>
  );
}

/** Estimated one-rep max over time for the strongest lifts. */
function Strength() {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const sessions = useStore((s) => s.sessions);
  const bests = useMemo(() => personalBests(sessions).slice(0, 5), [sessions]);
  const [picked, setPicked] = useState<string | null>(null);
  const name = bests.find((b) => b.name === picked)?.name ?? bests[0]?.name;
  const points = useMemo(() => (name ? maxHistory(name, sessions).map((m) => ({ at: m.at, value: m.max })) : []), [name, sessions]);
  return (
    <View style={{ gap: space.md }}>
      <T variant="heading">Estimated one-rep max</T>
      {!name ? (
        <T color={colors.muted}>Log weighted sets of 12 reps or fewer to see how strong each lift is getting.</T>
      ) : (
        <>
          <Card style={{ gap: space.md }}>
            <T variant="label">{name}</T>
            {points.length > 1 ? <TrendChart key={name} points={points} show={weight.show} caption={(p) => shortDate(p.at)} />
              : <T color={colors.muted}>{weight.show(points[0].value)} so far. Do it again to see a line.</T>}
          </Card>
          <Card style={{ paddingVertical: space.sm }}>
            {bests.map((b, i) => (
              <Pressable key={b.name} accessibilityRole="radio" accessibilityState={{ checked: b.name === name }}
                onPress={() => {
                  tap();
                  setPicked(b.name);
                }}
                style={[styles.row, i > 0 && styles.divider]}>
                <View style={[styles.pick, b.name === name && { backgroundColor: colors.accent }]} />
                <View style={{ flex: 1 }}>
                  <T variant="label">{b.name}</T>
                  <T variant="small" color={colors.muted}>Best set {b.reps} × {weight.show(b.kg)}</T>
                </View>
                <T variant="label">{weight.show(b.max)}</T>
              </Pressable>
            ))}
          </Card>
          <T variant="small" color={colors.muted}>The most you could probably lift once, worked out from your sets of 12 reps or fewer.</T>
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, gap: space.md, paddingVertical: space.sm },
  pick: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.sunken },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
}));
