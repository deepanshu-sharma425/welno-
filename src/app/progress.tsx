import { useMemo, useState } from 'react';
import { Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { bodyPaint, facing } from '@/components/BodyModel';
import { HeatLegend } from '@/components/HeatBody';
import { PointModel, type Paint } from '@/components/PointModel';
import { Ruler } from '@/components/Ruler';
import { Card, Chip, IconButton, Screen, Segments, T } from '@/components/ui';
import { findExercise } from '@/data/routines';
import { number, shortDate, useWeight } from '@/lib/format';
import { tap } from '@/lib/haptics';
import { FULL_WEEK, liftedEver, topSets, weeksOfSets } from '@/lib/progress';
import { useStore } from '@/lib/store';
import { hottest, muscleNames, personalBests, type Heat, type Muscle } from '@/lib/training';
import { barbell, loadBar, racks } from '@/models/barbell';
import { body, bodyParts } from '@/models/body';
import { LEVELS, nextTrophy, trophy } from '@/models/trophy';
import { makeStyles, space, useTheme } from '@/theme';

const views = ['Muscles', 'Strength', 'Trophy'] as const;
type ViewName = (typeof views)[number];
const day = (at: number) => new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric' });

/** Three things that grow with training, each as a 3D model: the body, the bar and a trophy. */
export default function ProgressScreen() {
  const { colors, panelHeat } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const weight = useWeight();
  const sessions = useStore((s) => s.sessions);
  const [now] = useState(() => Date.now());
  const [view, setView] = useState<ViewName>('Muscles');
  const [broken, setBroken] = useState(false);

  // Muscles
  const weeks = useMemo(() => weeksOfSets(sessions, now), [sessions, now]);
  const [weekAt, setWeekAt] = useState(weeks.length - 1);
  const [picked, setPicked] = useState<Muscle | null>(null);
  const week = weeks[Math.min(weekAt, weeks.length - 1)];

  // Strength
  const lifts = useMemo(() => personalBests(sessions).slice(0, 6).map((b) => b.name), [sessions]);
  const [chosen, setChosen] = useState<string | null>(null);
  const lift = chosen && lifts.includes(chosen) ? chosen : (lifts[0] ?? null);
  const tops = useMemo(() => (lift ? topSets(lift, sessions) : []), [lift, sessions]);
  const [liftAt, setLiftAt] = useState<number | null>(null);
  const top = tops[Math.min(liftAt ?? tops.length - 1, tops.length - 1)];
  const unit = weight.unit as 'kg' | 'lb';
  const loading = useMemo(() => loadBar(top?.kg ?? 0, unit), [top, unit]);

  // Trophy
  const lifted = useMemo(() => liftedEver(sessions), [sessions]);
  const goal = nextTrophy(lifted);

  const heat = useMemo<Heat>(() => Object.fromEntries(Object.entries(week.sets).map(([m, n]) => [m, Math.min(n / FULL_WEEK, 1)])), [week]);
  const model = useMemo(() => (view === 'Muscles' ? body() : view === 'Trophy' ? trophy() : barbell(loading, unit)), [view, loading, unit]);
  const paint = useMemo<Paint>(() => {
    if (view === 'Strength') return [{ color: '#D2D2D2' }, ...racks[unit].plates.map((p) => ({ color: p.color, glow: 1.15 }))];
    if (view === 'Trophy') {
      return Array.from({ length: LEVELS }, (_, i) => {
        const full = Math.min(Math.max(goal.progress * LEVELS - i, 0), 1);
        return full > 0 ? { color: colors.accent, glow: 0.5 + full * 0.85 } : { color: '#8C8C8C', glow: 0.55 };
      });
    }
    return bodyPaint(heat, panelHeat, picked);
  }, [view, unit, goal.progress, colors.accent, heat, panelHeat, picked]);
  const label = view === 'Muscles' ? `3D body. Most trained: ${hottest(heat, 4).join(', ') || 'nothing yet'}`
    : view === 'Strength' ? `3D barbell loaded with ${number(loading.total, 2)} ${unit}` : `3D trophy, ${Math.floor(goal.progress * 100)}% full`;

  return (
    <Screen bottomInset>
      <View style={styles.header}>
        <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/stats'))} />
        <T variant="title">Progress</T>
      </View>
      <Segments options={views} value={view} onChange={setView} />
      {!broken && (
        <Card style={styles.panel}>
          <PointModel model={model} paint={paint} size={Math.min(width - space.xl * 2, 380)} back={colors.panel} accent={colors.accent} label={label} draggable
            tilt={view === 'Strength' ? 0.32 : 0.1} facing={view === 'Muscles' ? facing(picked) : null} onFail={() => setBroken(true)} />
          {view === 'Muscles' && <View style={styles.legend}><HeatLegend dark low="No sets" high={`${FULL_WEEK}+ a week`} /></View>}
        </Card>
      )}

      {view === 'Muscles' ? (
        <>
          {weeks.length > 1 && (
            <Card>
              <Ruler live label="Week" buttons={['Earlier week', 'Later week']} count={weeks.length} every={5} value={weeks.indexOf(week)} onChange={setWeekAt}
                format={(i) => (i === weeks.length - 1 ? 'This week' : i === weeks.length - 2 ? 'Last week' : `From ${day(weeks[i].from)}`)} mark={(i) => day(weeks[i].from)} />
            </Card>
          )}
          <Muscles sets={week.sets} before={weeks[weeks.indexOf(week) - 1]?.sets} total={week.total} picked={picked} onPick={setPicked} />
        </>
      ) : view === 'Strength' ? (
        !lift || !top ? <T color={colors.muted}>Log weighted sets of 12 reps or fewer, and the plates on this bar will match your heaviest set.</T> : (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroller} contentContainerStyle={styles.chips}>
              {lifts.map((name) => (
                <Chip key={name} label={name} selected={name === lift} onPress={() => {
                  setChosen(name);
                  setLiftAt(null);
                }} />
              ))}
            </ScrollView>
            <Card style={{ gap: space.lg }}>
              {tops.length > 1 ? (
                <Ruler key={lift} label={`${shortDate(top.at)}, ${top.reps} ${top.reps === 1 ? 'rep' : 'reps'}`} buttons={['Earlier workout', 'Later workout']} count={tops.length} every={5} value={tops.indexOf(top)} onChange={setLiftAt}
                  format={(i) => weight.show(tops[i].kg)} mark={(i) => day(tops[i].at)} />
              ) : (
                <View>
                  <T variant="small" color={colors.muted}>{shortDate(top.at)}, {top.reps} {top.reps === 1 ? 'rep' : 'reps'}</T>
                  <T variant="title">{weight.show(top.kg)}</T>
                </View>
              )}
              <View style={{ gap: space.xs }}>
                <T>{loading.side.length ? `Plates on each side: ${loading.side.join(' + ')} ${unit}.` : `Just the ${racks[unit].bar} ${unit} bar.`}</T>
                <T variant="small" color={colors.muted}>
                  {findExercise(lift)?.equipment === 'Barbell' ? `Counting a ${racks[unit].bar} ${unit} bar.` : 'You don’t use a barbell for this one. This is how much the weight would be on a bar.'}
                </T>
                {tops.length > 1 && <Gain by={top.kg - tops[0].kg} />}
              </View>
            </Card>
          </>
        )
      ) : (
        <Card style={{ gap: space.md }}>
          <View>
            <T variant="small" color={colors.muted}>Lifted in total</T>
            <T variant="title">{weight.show(lifted)}</T>
          </View>
          <T>{goal.to === null ? 'You’ve filled every trophy there is.' : `${weight.show(Math.ceil(goal.to - lifted))} more fills this trophy, at ${weight.show(goal.to)}.`}</T>
          {goal.won > 0 && (
            <View style={styles.won} accessible accessibilityLabel={`${goal.won} ${goal.won === 1 ? 'trophy' : 'trophies'} won`}>
              {Array.from({ length: goal.won }, (_, i) => <Ionicons key={i} name="trophy" size={26} color={colors.accent} />)}
            </View>
          )}
          <T variant="small" color={colors.muted}>Every rep counts for the weight you lifted. Bodyweight reps aren’t included.</T>
        </Card>
      )}
    </Screen>
  );
}

function Gain({ by }: { by: number }) {
  const { colors } = useTheme();
  const weight = useWeight();
  if (Math.abs(by) < 0.1) return null;
  return <T color={colors.muted}>{weight.show(Math.abs(by))} {by > 0 ? 'more' : 'less'} than your first time.</T>;
}

/** Sets per muscle in the chosen week, most first, and the change from the week before. */
function Muscles({ sets, before = {}, total, picked, onPick }: { sets: Heat; before?: Heat; total: number; picked: Muscle | null; onPick: (m: Muscle | null) => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const list = bodyParts.filter((m) => sets[m]).sort((a, b) => sets[b]! - sets[a]!);
  const missed = bodyParts.filter((m) => !sets[m]);
  if (!list.length) return <T color={colors.muted}>No sets this week. Muscles light up as you train them.</T>;
  return (
    <>
      <Card style={{ paddingVertical: space.sm }}>
        {list.map((m, i) => {
          const change = sets[m]! - (before[m] ?? 0);
          return (
            <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: picked === m }} accessibilityHint="Shows it on the body" style={[styles.row, i > 0 && styles.divider]}
              onPress={() => {
                tap();
                onPick(picked === m ? null : m);
              }}>
              <View style={[styles.dot, picked === m && { backgroundColor: colors.accent }]} />
              <T variant="label" style={{ flex: 1 }}>{muscleNames[m]}</T>
              <T variant="small" color={colors.muted}>{change ? `${change > 0 ? '+' : '−'}${number(Math.abs(change), 1)}` : 'same'}</T>
              <T variant="label" style={styles.sets}>{number(sets[m]!, 1)}</T>
            </Pressable>
          );
        })}
      </Card>
      <T variant="small" color={colors.muted}>
        {total} {total === 1 ? 'set' : 'sets'} in all, against the week before. A set that only helps a muscle counts as half.{missed.length > 0 && ` Not trained: ${missed.map((m) => muscleNames[m]).join(', ').toLowerCase()}.`}
      </T>
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  panel: { backgroundColor: colors.panel, alignItems: 'center', padding: 0, overflow: 'hidden' },
  legend: { alignSelf: 'stretch', paddingHorizontal: space.xl, paddingBottom: space.xl, paddingTop: space.sm },
  scroller: { flexGrow: 0, marginHorizontal: -space.xl },
  chips: { gap: space.sm, paddingHorizontal: space.xl },
  won: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: space.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.sunken },
  sets: { minWidth: 36, textAlign: 'right' },
}));
