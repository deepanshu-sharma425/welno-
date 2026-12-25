import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { number, useWeight } from '@/lib/format';
import { weeklyAverages } from '@/lib/insights';
import { useStore } from '@/lib/store';
import { dayKey } from '@/lib/training';
import { ranges, rangeText, strengthTrend, weekTotals, type Range, type WeekTotal } from '@/lib/trends';
import { makeStyles, space, useTheme } from '@/theme';
import { TrendChart } from './TrendChart';
import { Button, Card, Chip, Segments, T } from './ui';

export const views = ['Weight', 'Strength', 'Lifted', 'Calories', 'Time'] as const;
export type Graph = (typeof views)[number];
const spans = Object.keys(ranges) as Range[];

export const percent = (n: number, digits = 0) => {
  const text = number(Math.abs(n), digits);
  return `${text === '0' ? '' : n > 0 ? '+' : '−'}${text}%`;
};
const day = (at: number) => new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric' });

/** Graphs over weeks and months: body weight, strength, and what was lifted, burned and trained each week. */
export function OverTime({ view, onView, at }: { view: Graph; onView: (view: Graph) => void; /** The end of today. */ at: number }) {
  const styles = useStyles();
  const [range, setRange] = useState<Range>('3M');
  return (
    <View style={{ gap: space.md }}>
      <View style={styles.chips}>
        {views.map((v) => <Chip fill key={v} label={v} selected={v === view} onPress={() => onView(v)} />)}
      </View>
      <Segments options={spans} value={range} onChange={setRange} />
      {view === 'Weight' ? <BodyWeight at={at} range={range} />
        : view === 'Strength' ? <StrengthChange at={at} range={range} />
          : <Weekly key={view} at={at} range={range} view={view} />}
    </View>
  );
}

function BodyWeight({ at, range }: { at: number; range: Range }) {
  const { colors } = useTheme();
  const weight = useWeight();
  const { weights, target } = useStore((s) => s.profile);
  const weeks = useMemo(() => weeklyAverages(weights, at, ranges[range]), [weights, at, range]);
  const button = <Button title={weeks.length ? 'Update weight' : 'Log your weight'} icon="scale-outline" bg={colors.bg} onPress={() => router.push('/weight')} />;
  if (weeks.length < 2) {
    return <Empty title={weeks.length ? `${weight.show(weeks[0].kg)} so far` : 'No weigh-ins yet'} text="Weigh in during two different weeks and your line starts here." action={button} />;
  }
  const [first, last] = [weeks[0], weeks[weeks.length - 1]];
  const moved = last.kg - first.kg;
  const from = dayKey(first.at - 7 * 86_400_000);
  const dots = Object.keys(weights).filter((d) => d > from && d <= dayKey(at)).map((d) => ({ at: new Date(`${d}T12:00`).getTime(), value: weights[d] }));
  const left = target ? Math.abs(target.kg - last.kg) : 0;
  const reached = target && (target.kg <= target.from ? last.kg <= target.kg : last.kg >= target.kg);
  return (
    <Card style={{ gap: space.lg }}>
      <T variant="heading">{Math.abs(moved) < 0.1 ? 'Steady' : `${moved < 0 ? 'Down' : 'Up'} ${weight.fine(Math.abs(moved))}`} since {day(first.at)}</T>
      <TrendChart key={range} points={weeks.map((w) => ({ at: w.at, value: w.kg }))} dots={dots} goal={target?.kg} show={weight.show} caption={(p) => `7 days to ${day(p.at)}`} />
      <T variant="small" color={colors.muted}>
        The line is your weekly average and the faint dots are single weigh-ins.
        {target ? ` The dotted line is your target${reached ? ', and you’ve reached it' : `, ${weight.fine(left)} away`}.` : ''}
      </T>
      {button}
    </Card>
  );
}

function StrengthChange({ at, range }: { at: number; range: Range }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const sessions = useStore((s) => s.sessions);
  const { points, lifts } = useMemo(() => strengthTrend(sessions, at, ranges[range]), [sessions, at, range]);
  if (points.length < 2) return <Empty title="Not enough lifts yet" text="Do the same weighted lift on two different days, in sets of 12 or fewer, and this shows how much stronger you’re getting." />;
  const change = Math.round(points[points.length - 1].value);
  return (
    <Card style={{ gap: space.lg }}>
      <T variant="heading">{change === 0 ? 'As strong as' : `${Math.abs(change)}% ${change > 0 ? 'stronger' : 'weaker'} than`} on {day(points[0].at)}</T>
      <TrendChart key={range} points={points} show={(n) => percent(n, 1)} caption={(p) => `Week to ${day(p.at)}`} />
      <View>
        {lifts.slice(0, 5).map((l, i) => (
          <View key={l.name} style={[styles.row, i > 0 && styles.divider]}>
            <View style={{ flex: 1 }}>
              <T variant="label">{l.name}</T>
              <T variant="small" color={colors.muted}>{weight.show(l.from)} to {weight.show(l.to)}</T>
            </View>
            <T variant="label">{percent(l.percent)}</T>
          </View>
        ))}
      </View>
      <T variant="small" color={colors.muted}>
        The average change in the most you could lift once, over {lifts.length === 1 ? 'the one lift' : `the ${lifts.length} lifts`} you’ve done on more than one day.
      </T>
    </Card>
  );
}

function Weekly({ at, range, view }: { at: number; range: Range; view: Exclude<Graph, 'Weight' | 'Strength'> }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const sessions = useStore((s) => s.sessions);
  const { full, now } = useMemo(() => weekTotals(sessions, at, ranges[range]), [sessions, at, range]);
  const [value, show]: [(w: WeekTotal) => number, (n: number) => string] = view === 'Lifted' ? [(w) => w.volume, (n) => weight.show(Math.round(n))]
    : view === 'Calories' ? [(w) => w.kcal, (n) => `${number(n)} kcal`] : [(w) => w.minutes, (n) => `${number(n)} min`];
  if (full.length < 2) {
    return <Empty title={`${show(value(now))} this week so far`} text="Each full week, Monday to Sunday, becomes a point on this graph. It starts after your second one." />;
  }
  const values = full.map(value);
  const rows = [
    ['Average week', show(values.reduce((a, b) => a + b, 0) / values.length)],
    ['Best week', show(Math.max(...values))],
    ['This week so far', show(value(now))],
  ];
  return (
    <Card style={{ gap: space.lg }}>
      <T variant="heading">{view === 'Lifted' ? 'Weight lifted' : view === 'Calories' ? 'Burned in workouts' : 'Training time'} each week</T>
      <TrendChart key={range} fromZero points={full.map((w) => ({ at: w.at, value: value(w) }))} show={show} caption={(p) => `Week to ${day(p.at)}`} />
      <View>
        {rows.map(([label, text], i) => (
          <View key={label} style={[styles.row, i > 0 && styles.divider]}>
            <T color={colors.muted} style={{ flex: 1 }}>{label}</T>
            <T variant="label">{text}</T>
          </View>
        ))}
      </View>
      {full.length < ranges[range] - 1 && <T variant="small" color={colors.muted}>It starts at your first workout, so it doesn’t fill {rangeText[range]} yet.</T>}
    </Card>
  );
}

function Empty({ title, text, action }: { title: string; text: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space.md }}>
      <T variant="heading">{title}</T>
      <T color={colors.muted}>{text}</T>
      {action}
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: space.md, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
}));
