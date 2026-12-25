import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { WeightRuler } from '@/components/BodySize';
import { TrendChart } from '@/components/TrendChart';
import { Button, Card, IconButton, Screen, T } from '@/components/ui';
import { sync } from '@/lib/api';
import { useWeight } from '@/lib/format';
import { success } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { isMinor } from '@/lib/calories';
import { plateau, plateauAdvice, wantsLess, weeklyAverages, weightPlan } from '@/lib/insights';
import { bmi } from '@/lib/nutrition';
import { deleteWeighIn, saveProfile, useStore } from '@/lib/store';
import { useSteps } from '@/lib/steps';
import { dayKey, lastDays } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';

const time = (day: string) => new Date(`${day}T12:00`).getTime();
const signed = (n: number, show: (kg: number) => string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${show(Math.abs(n))}`;

/** Log today's weight, set a target and follow the progress. */
export default function WeightScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const now = useNow(60_000);
  const { kg, cm, weights, target, goal, born } = useStore((s) => s.profile);
  const steps = useSteps();
  const [reading, setReading] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);
  const [editing, setEditing] = useState(false);
  useEffect(() => () => void sync(), []);

  const plan = weightPlan(weights, kg, target, now);
  const days = Object.keys(weights).sort();
  const weeks = weeklyAverages(weights, now);
  const recent = days.filter((d) => weeks.length > 0 && d > dayKey(weeks[0].at - 7 * 86_400_000));
  const minor = isMinor(born);
  const stuck = plateau(weights, now, { losing: !minor && wantsLess(kg, target, goal), lowest: bmi(kg, cm).low });
  const loggedToday = weights[dayKey(now)] !== undefined;

  return (
    <Screen bottomInset>
      <View style={styles.header}>
        <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <T variant="title">Weight</T>
      </View>

      <Card style={{ gap: space.lg }}>
        <WeightRuler live label="Today" kg={kg} onChange={(v) => {
          setReading(v);
          setSaved(false);
        }} />
        <Button title={saved ? 'Saved' : loggedToday ? 'Update today’s weight' : 'Save today’s weight'} icon={saved ? 'checkmark' : undefined} onPress={() => {
          success();
          saveProfile({ kg: reading ?? kg });
          setReading(null);
          setSaved(true);
          void sync();
        }} />
      </Card>

      {editing ? <TargetEditor onDone={() => setEditing(false)} /> : target ? (
        <Card style={{ gap: space.lg }}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <T variant="small" color={colors.muted}>Target {weight.show(target.kg)}</T>
              <T variant="title">{plan.reached ? 'Target reached' : `${weight.show(plan.left ?? 0)} to go`}</T>
            </View>
            <IconButton name="create-outline" label="Change target" bg={colors.bg} onPress={() => setEditing(true)} />
          </View>
          <View style={styles.track} accessible accessibilityLabel={`${Math.round(plan.progress * 100)}% of the way to your target`}>
            <View style={[styles.fill, { width: `${Math.max(plan.progress * 100, 4)}%` }]} />
          </View>
          <T color={colors.muted}>
            {plan.reached ? 'Well done. Set a new target, or keep logging to hold steady.'
              : stuck !== null ? 'Your weight has been flat for two weeks. See below for what to try.'
                : plan.weeks !== null ? `At your recent pace, about ${plan.weeks} more ${plan.weeks === 1 ? 'week' : 'weeks'}.`
                : plan.perWeek === null ? 'Log your weight over at least a week to see your pace.' : 'Your weight isn’t moving towards the target right now.'}
          </T>
        </Card>
      ) : <Button title="Set a target weight" icon="flag" bg={colors.surface} onPress={() => setEditing(true)} />}

      {plan.tooFast && (
        <Card>
          <T>You’re losing more than 1% of your weight a week. Slower is easier to keep up and protects muscle, so consider eating a little more. If you didn’t mean to lose weight, see a doctor.</T>
        </Card>
      )}

      {stuck !== null && (
        <Card style={{ gap: space.sm }}>
          <T variant="heading">Holding at {weight.show(stuck)}</T>
          <T>Your weekly average hasn’t moved for two weeks. {plateauAdvice(lastDays(7, new Date(now)).slice(0, 6).map((d) => steps.days[dayKey(d)] ?? 0))}</T>
          <T variant="small" color={colors.muted}>If you’ve just started lifting, new muscle and water can hide fat loss for a few weeks.</T>
        </Card>
      )}

      {days.length > 0 && (
        <Card style={{ gap: space.lg }}>
          <T variant="heading">Weekly average</T>
          {weeks.length > 1 ? (
            <>
              <TrendChart points={weeks.map((w) => ({ at: w.at, value: w.kg }))} dots={recent.map((d) => ({ at: time(d), value: weights[d] }))}
                goal={target?.kg} show={weight.show} caption={(p) => `7 days to ${new Date(p.at).toLocaleDateString('en', { month: 'short', day: 'numeric' })}`} />
              <T variant="small" color={colors.muted}>The line is your weekly average and the faint dots are single weigh-ins.{target ? ' The dotted line is your target.' : ''}</T>
              {plan.perWeek !== null && stuck === null && <T color={colors.muted}>{Math.abs(plan.perWeek) < 0.05 ? 'Steady lately' : `${signed(plan.perWeek, weight.show)} a week lately`}</T>}
            </>
          ) : <T color={colors.muted}>Keep weighing in, and next week you’ll see your weekly average change here. It smooths out day-to-day swings.</T>}
        </Card>
      )}

      {days.length > 0 && (
        <View style={{ gap: space.md }}>
          <T variant="heading">Weigh-ins</T>
          <Card style={{ paddingVertical: space.sm }}>
            {days.slice(-14).reverse().map((day, i) => {
              const before = days[days.indexOf(day) - 1];
              return (
                <View key={day} style={[styles.row, i > 0 && styles.divider]}>
                  <View style={{ flex: 1 }}>
                    <T variant="label">{weight.show(weights[day])}</T>
                    <T variant="small" color={colors.muted}>
                      {new Date(time(day)).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' })}
                      {before ? `, ${signed(weights[day] - weights[before], weight.show)}` : ''}
                    </T>
                  </View>
                  {days.length > 1 && <IconButton name="trash-outline" label={`Delete weigh-in from ${day}`} bg={colors.bg} onPress={() => {
                    deleteWeighIn(day);
                    setReading(null);
                    setSaved(false);
                  }} />}
                </View>
              );
            })}
          </Card>
        </View>
      )}
      <T variant="small" color={colors.muted}>Weight moves up and down by a kilo or two from day to day. Weigh in at the same time of day and watch the trend.</T>
      {!minor && bmi(kg, cm).band === 'Below' && <T variant="small" color={colors.muted}>You’re below the usual range for your height, so targets start at the bottom of it.</T>}
    </Screen>
  );
}

function TargetEditor({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const { kg, cm, goal, target, born } = useStore((s) => s.profile);
  const { low } = bmi(kg, cm);
  const minor = isMinor(born);
  // Targets never go below the usual range for this height, and never down for someone who is still growing.
  const lowest = Math.max(30, minor ? kg : low);
  const [value, setValue] = useState(() => Math.max(Math.ceil(lowest), target?.kg ?? Math.round(kg * (goal === 'Lose fat' ? 0.95 : 1) * 2) / 2));
  return (
    <Card style={{ gap: space.lg }}>
      <WeightRuler live label="Target" kg={value} from={lowest} onChange={setValue} />
      <T variant="small" color={colors.muted}>
        {minor ? 'Weight-loss targets are for adults. If your weight worries you, talk to a doctor.'
          : `The usual range for your height starts at ${weight.show(low)}. Losing 5% is a good first step.`}
      </T>
      <Button title="Save target" onPress={() => {
        success();
        saveProfile({ target: { kg: value, from: kg } });
        onDone();
      }} />
      <View style={styles.header}>
        <Button title="Cancel" bg={colors.bg} style={{ flex: 1 }} onPress={onDone} />
        {target && (
          <Button title="Remove" bg={colors.bg} style={{ flex: 1 }} onPress={() => {
            saveProfile({ target: null });
            onDone();
          }} />
        )}
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  track: { height: 14, borderRadius: radius.pill, backgroundColor: colors.sunken, overflow: 'hidden' },
  fill: { height: 14, borderRadius: radius.pill, backgroundColor: colors.accent },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 64, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
}));
