import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Rings } from '@/components/Rings';
import { RoutineRow, SessionRow } from '@/components/rows';
import { Dashboard } from '@/components/Dashboard';
import { StreakBadge, StreakCard } from '@/components/StreakCard';
import { FoodSummary } from '@/components/FoodSummary';
import { StepsCard } from '@/components/StepsCard';
import { Button, Card, IconButton, Screen, T, Touch } from '@/components/ui';
import { builtIn, findExercise, goals } from '@/data/routines';
import { workoutGoal } from '@/lib/calories';
import { number } from '@/lib/format';
import { success, tap } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { intro } from '@/lib/metadata';
import { useSteps } from '@/lib/steps';
import { addWater, useStore, waterOn } from '@/lib/store';
import { dayKey, freshest, lastDays, recovery, totalsByDay } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';

const none = { kcal: 0, minutes: 0 };

export const generateMetadata = () => intro;

export default function HomeScreen() {
  const { colors, panelData } = useTheme();
  const styles = useStyles();
  const sessions = useStore((s) => s.sessions);
  const routines = useStore((s) => s.routines);
  const active = useStore((s) => s.active);
  const kcalGoal = workoutGoal(useStore((s) => s.profile.kg));
  const steps = useSteps();
  const now = useNow(60_000);
  const todayKey = dayKey(now);
  const water = waterOn(todayKey, useStore((s) => s.water));
  const [picked, setPicked] = useState<string | null>(null);

  const days = useMemo(() => lastDays(7, new Date(`${todayKey}T12:00`)), [todayKey]);
  const totals = useMemo(() => totalsByDay(sessions), [sessions]);
  // Suggest whatever trains the most recovered muscles, the user's own routines first.
  const next = useMemo(
    () => freshest([...routines, ...builtIn], (r) => r.items.flatMap((i) => findExercise(i.name)?.primary ?? []), recovery(sessions, now)),
    [routines, sessions, now]);
  const selected = picked && days.some((d) => dayKey(d) === picked) ? picked : todayKey;
  const isToday = selected === todayKey;
  const { kcal, minutes } = totals[selected] ?? none;
  const walked = steps.days[selected] ?? 0;
  const left = kcalGoal - kcal;
  const thatDay = sessions.filter((s) => dayKey(s.startedAt) === selected);

  return (
    <Screen>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <T variant="title" numberOfLines={1} adjustsFontSizeToFit>{isToday ? 'Today' : new Date(`${selected}T12:00`).toLocaleDateString('en', { weekday: 'long' })}</T>
          <T color={colors.muted}>
            {new Date(`${selected}T12:00`).toLocaleDateString('en', { month: 'long', day: 'numeric' })}
          </T>
        </View>
        <StreakBadge />
      </View>

      <View style={styles.week}>
        {days.map((date) => {
          const key = dayKey(date);
          const on = key === selected;
          return (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={date.toDateString()}
              accessibilityState={{ selected: on }}
              onPress={() => {
                tap();
                setPicked(key);
              }}
              style={[styles.day, on && { backgroundColor: colors.ink }]}>
              <T variant="small" color={on ? colors.onInkMuted : colors.muted}>{date.toLocaleDateString('en', { weekday: 'narrow' })}</T>
              <T variant="label" color={on ? colors.onInk : colors.ink}>{date.getDate()}</T>
            </Pressable>
          );
        })}
      </View>

      <Card style={styles.hero}>
        <Rings size={216} track={colors.panelRaised} rings={[
          { progress: kcal / kcalGoal, color: panelData.kcal },
          { progress: minutes / goals.minutes, color: panelData.minutes },
          { progress: walked / goals.steps, color: panelData.steps },
        ]}>
          <T variant="title" color={colors.onPanel}>{Math.round((kcal / kcalGoal) * 100)}%</T>
        </Rings>
        <T variant="heading" color={colors.onPanel} style={{ textAlign: 'center' }}>
          {left <= 0 ? 'Workout goal reached' : isToday ? `${left} kcal to your workout goal` : `${left} kcal short of the goal`}
        </T>
        <View style={styles.legend}>
          <Legend color={panelData.kcal} value={number(kcal)} label="kcal" />
          <Legend color={panelData.minutes} value={number(Math.round(minutes))} label="minutes" />
          <Legend color={panelData.steps} value={steps.status === 'connected' ? number(walked) : '–'} label="steps" />
        </View>
      </Card>

      {isToday && <Dashboard now={now} />}
      <StreakCard />
      {steps.status !== 'connected' && <StepsCard />}

      <Touch accessibilityRole="button" accessibilityLabel="Open food log" onPress={() => router.navigate({ pathname: '/food', params: { day: selected } })}>
        <FoodSummary day={selected} />
      </Touch>

      {isToday && (
        <Card>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <T variant="heading">Water</T>
              <T variant="small" color={colors.muted}>{water} of {goals.water} glasses</T>
            </View>
            <IconButton name="remove" label="Remove a glass" bg={colors.bg} disabled={water === 0} onPress={() => addWater(-1)} />
            <IconButton name="add" label="Add a glass" bg={colors.bg} disabled={water >= goals.water} onPress={() => {
              if (water + 1 >= goals.water) success();
              addWater(1);
            }} />
          </View>
          <View style={styles.glasses}>
            {Array.from({ length: goals.water }, (_, i) => (
              <View key={i} style={[styles.glass, i < water && { backgroundColor: colors.ink }]} />
            ))}
          </View>
        </Card>
      )}

      {thatDay.length > 0 && (
        <View style={{ gap: space.md }}>
          <T variant="heading">Finished</T>
          {thatDay.map((s) => <SessionRow key={s.id} session={s} />)}
        </View>
      )}
      {isToday && (
        <View style={{ gap: space.md }}>
          <T variant="heading">{active ? 'In progress' : 'Next workout'}</T>
          {active ? (
            <Button title={`Resume ${active.title}`} icon="play" onPress={() => router.push('/session')} />
          ) : (
            <>
              <RoutineRow routine={next.pick} />
              {sessions.length > 0 && (
                <T variant="small" color={colors.muted}>
                  {next.ready ? 'Picked because these muscles have recovered.' : 'Your least tired option. A rest day would be fine too.'}
                </T>
              )}
              <Button title="Build one for me" icon="flash" bg={colors.surface} onPress={() => router.push('/generate')} />
            </>
          )}
        </View>
      )}
    </Screen>
  );
}

const Legend = ({ color, value, label }: { color: string; value: string; label: string }) => {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <View style={{ width: 12, height: 12, borderRadius: 6, marginBottom: space.xs, backgroundColor: color }} />
      <T variant="heading" color={colors.onPanel}>{value}</T>
      <T variant="small" color={colors.onPanelMuted}>{label}</T>
    </View>
  );
};

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  week: { flexDirection: 'row', gap: space.xs },
  day: { flex: 1, minHeight: 64, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', gap: 2 },
  hero: { backgroundColor: colors.panel, alignItems: 'center', gap: space.xl, paddingVertical: space.xxl },
  legend: { flexDirection: 'row', alignSelf: 'stretch' },
  glasses: { flexDirection: 'row', gap: 6, marginTop: space.lg },
  glass: { flex: 1, height: 36, borderRadius: 10, backgroundColor: colors.bg },
}));
