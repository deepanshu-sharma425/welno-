import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { HeatReplay } from '@/components/HeatBody';
import { MuscleRatings } from '@/components/RateMuscle';
import { Rings } from '@/components/Rings';
import { Button, Card, IconButton, Screen, T } from '@/components/ui';
import { fetchNote } from '@/lib/api';
import { weightOn } from '@/lib/calories';
import { describeNext, describePart, describeSet, number, useWeight } from '@/lib/format';
import { recordText, sessionRecords } from '@/lib/records';
import { useStore } from '@/lib/store';
import { averageKg, dayKey, heatFrames, previousOf, setCount, volumeKg, type Session } from '@/lib/training';
import { assess, type Assessment } from '@/ml/coach';
import { makeStyles, space, useTheme } from '@/theme';

const verdictColor = { Good: 'onPanel', Fair: 'mid', 'Needs work': 'accent' } as const;

export default function HistoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const sessions = useStore((s) => s.sessions);
  const session = sessions.find((s) => s.id === id);
  return session ? <Result session={session} sessions={sessions} /> : <Redirect href="/workouts" />;
}

function Result({ session, sessions }: { session: Session; sessions: Session[] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const result = useMemo(() => assess(session, sessions), [session, sessions]);
  const frames = useMemo(() => heatFrames(session.exercises), [session]);
  const previous = useMemo(() => previousOf(session, sessions), [session, sessions]);

  const records = useMemo(() => sessionRecords(session, sessions), [session, sessions]);
  const { weights, kg: today } = useStore((s) => s.profile);
  const kg = weightOn(weights, dayKey(session.startedAt), today);

  return (
    <Screen bottomInset>
      <View style={styles.row}>
        <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/workouts'))} />
        <View style={{ flex: 1 }}>
          <T variant="heading" numberOfLines={1}>{session.title}</T>
          <T variant="small" color={colors.muted}>
            {new Date(session.startedAt).toLocaleDateString('en', { weekday: 'long', month: 'long', day: 'numeric' })}
          </T>
        </View>
      </View>

      <Card style={styles.verdict}>
        <Rings size={112} stroke={12} track={colors.panelRaised}
          rings={[{ progress: result.score / 100, color: colors[verdictColor[result.verdict]] }]}>
          <T variant="title" color={colors.onPanel}>{result.score}</T>
        </Rings>
        <View style={{ flex: 1 }}>
          <T variant="title" color={colors[verdictColor[result.verdict]]}>{result.verdict}</T>
          <T color={colors.onPanelMuted}>
            For your goal: {result.goal.toLowerCase()}
          </T>
          <T color={colors.onPanelMuted}>
            {session.kcal} kcal in {Math.max(1, Math.round(session.seconds / 60))} min
          </T>
        </View>
      </Card>

      {records.length > 0 && (
        <Card style={{ gap: space.sm, backgroundColor: colors.light }}>
          <View style={styles.row}>
            <Ionicons name="trophy" size={22} color={colors.onFill} />
            <T variant="heading" color={colors.onFill}>{records.length === 1 ? 'New record' : `${records.length} new records`}</T>
          </View>
          <T color={colors.onFill}>You’re going great. Keep it up.</T>
          {records.map((r) => <T key={r.name} color={colors.onFill}>{r.name}: {describePart(r.part, weight)}, {recordText[r.kind]}</T>)}
        </Card>
      )}

      <Findings title="What to improve" icon="arrow-up-circle" color={colors.accent} items={result.improvements}
        empty="Nothing stands out. Repeat this and build up slowly." />
      {result.strengths.length > 0 && <Findings title="What went well" icon="checkmark-circle" color={colors.ink} items={result.strengths} />}

      <NextTime session={session} />
      <MuscleRatings session={session} />
      <CoachNote session={session} result={result} />
      <Compare session={session} previous={previous} />
      <Card><HeatReplay frames={frames} /></Card>

      <Card style={{ gap: space.lg }}>
        {session.exercises.map((e) => (
          <View key={e.name} style={{ gap: 2 }}>
            <T variant="label">{e.name}</T>
            {e.sets.length === 0 && <T variant="small" color={colors.muted}>Skipped</T>}
            {e.sets.map((s, i) => <T key={i} variant="small" color={colors.muted}>{i + 1}. {describeSet(s, weight)}</T>)}
          </View>
        ))}
      </Card>
      <T variant="small" color={colors.muted}>
        The score comes from a small model on your phone, trained on simulated workouts that follow general training
        guidelines. It can’t see your form, and it isn’t medical advice. Calories are what you burned on top of resting,
        worked out for a body of {weight.show(kg)}: the weight you lifted and how far it moved, your own body moving with it, and the speed of
        walks and runs. A heavier body burns more doing the same thing. Expect them to be off by a fifth or so.
      </T>
    </Screen>
  );
}

function Findings({ title, icon, color, items, empty }: {
  title: string; icon: 'arrow-up-circle' | 'checkmark-circle'; color: string; items: string[]; empty?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={{ gap: space.md }}>
      <T variant="heading">{title}</T>
      {items.length === 0 && <T color={colors.muted}>{empty}</T>}
      {items.map((text) => (
        <View key={text} style={styles.finding}>
          <Ionicons name={icon} size={22} color={color} />
          <T style={{ flex: 1 }}>{text}</T>
        </View>
      ))}
    </View>
  );
}

function CoachNote({ session, result }: { session: Session; result: Assessment }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const note = useStore((s) => s.notes[session.id]);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    fetchNote(session, result).catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [session, result, attempt]);

  return (
    <Card style={{ gap: space.md }}>
      <T variant="heading">Coach’s note</T>
      {note ? (
        <>
          <T>{note.summary}</T>
          {note.next.map((text) => (
            <View key={text} style={styles.finding}>
              <Ionicons name="arrow-forward" size={20} color={colors.muted} />
              <T style={{ flex: 1 }}>{text}</T>
            </View>
          ))}
        </>
      ) : failed ? (
        <>
          <T color={colors.muted}>Couldn’t reach the coach. Your score and workout are saved.</T>
          <Button title="Try again" bg={colors.bg} onPress={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }} />
        </>
      ) : (
        <View style={styles.finding}>
          <ActivityIndicator color={colors.ink} />
          <T color={colors.muted}>Reading your workout</T>
        </View>
      )}
    </Card>
  );
}

/** Where every planned set reached its target, so the next session should ask for a little more. */
function NextTime({ session }: { session: Session }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const ready = session.exercises.flatMap((e) => {
    const text = describeNext(e, weight);
    return text ? [{ name: e.name, text }] : [];
  });
  if (!ready.length) return null;
  return (
    <Card style={{ gap: space.md }}>
      <View>
        <T variant="heading">Next time</T>
        <T variant="small" color={colors.muted}>You finished every set of these at the full target.</T>
      </View>
      {ready.map((r) => (
        <View key={r.name} style={styles.finding}>
          <Ionicons name="trending-up" size={22} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <T variant="label">{r.text}</T>
            <T variant="small" color={colors.muted}>{r.name}</T>
          </View>
        </View>
      ))}
    </Card>
  );
}

/** Effort times average weight. Work without weights compares effort alone. */
function intensity(s: Session, useKg: boolean) {
  return s.effort * (useKg ? averageKg(s.exercises) : 1);
}

function Compare({ session, previous }: { session: Session; previous?: Session }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  if (!previous) {
    return (
      <Card style={{ gap: space.xs }}>
        <T variant="heading">Compared with last time</T>
        <T color={colors.muted}>Do this workout again to see how its intensity changes.</T>
      </Card>
    );
  }
  const weighted = averageKg(session.exercises) > 0 && averageKg(previous.exercises) > 0;
  const before = intensity(previous, weighted);
  const change = before ? Math.round((intensity(session, weighted) / before - 1) * 100) : 0;
  const rows: [string, (s: Session) => number, (n: number) => string][] = [
    ['Effort', (s) => s.effort, (n) => `${n}/10`],
    ...(weighted ? [
      ['Average weight', (s: Session) => averageKg(s.exercises), weight.show] as [string, (s: Session) => number, (n: number) => string],
      ['Total lifted', (s: Session) => volumeKg(s.exercises), weight.show] as [string, (s: Session) => number, (n: number) => string],
    ] : []),
    ['Sets', (s) => setCount(s.exercises), (n) => String(n)],
    ['Calories', (s) => s.kcal, (n) => `${number(n)}`],
  ];
  return (
    <Card style={{ gap: space.md }}>
      <View>
        <T variant="heading">
          {change === 0 ? 'Same intensity as last time' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} intense than last time`}
        </T>
        <T variant="small" color={colors.muted}>{weighted ? 'Effort multiplied by average weight' : 'Based on how hard it felt'}</T>
      </View>
      <View style={styles.row}>
        <T variant="small" color={colors.muted} style={{ flex: 1.3 }}> </T>
        <T variant="small" color={colors.muted} style={styles.cell}>Last time</T>
        <T variant="small" color={colors.muted} style={styles.cell}>This time</T>
      </View>
      {rows.map(([label, value, show]) => (
        <View key={label} style={styles.row}>
          <T variant="small" color={colors.muted} style={{ flex: 1.3 }}>{label}</T>
          <T variant="small" style={styles.cell}>{show(value(previous))}</T>
          <T variant="label" style={styles.cell}>{show(value(session))}</T>
        </View>
      ))}
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  verdict: { flexDirection: 'row', alignItems: 'center', gap: space.xl, backgroundColor: colors.panel },
  finding: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  cell: { flex: 1, textAlign: 'right' },
}));
