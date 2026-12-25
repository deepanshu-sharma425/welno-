import { useCallback, useEffect, useMemo, useState } from 'react';
import { Animated, Platform, Pressable, ScrollView, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AlertPrompt } from '@/components/AlertPrompt';
import { ExerciseCard } from '@/components/ExerciseCard';
import { RatePrompt, soreOn } from '@/components/RateMuscle';
import { Button, IconButton, LightStatusBar, T, Touch } from '@/components/ui';
import { sync } from '@/lib/api';
import { clock, describePart, useWeight } from '@/lib/format';
import { complete, remove } from '@/lib/haptics';
import { useBack, useNow } from '@/lib/hooks';
import { recordText, type SetRecord } from '@/lib/records';
import { discardWorkout, elapsedMs, finishWorkout, get, setRest, toggleClock, useStore } from '@/lib/store';
import { setCount } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';

const efforts = [
  [2, 'Very easy', 'Could have gone all day'],
  [4, 'Easy', 'Comfortable throughout'],
  [6, 'Moderate', 'Working, four or so reps left'],
  [8, 'Hard', 'Two reps left on most sets'],
  [10, 'All out', 'Nothing left'],
] as const;

export default function SessionScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const active = useStore((s) => s.active);
  const sessions = useStore((s) => s.sessions);
  const sore = useMemo(() => (active ? soreOn(active, sessions, active.startedAt) : null), [active, sessions]);
  const [open, setOpen] = useState(() => get().active?.exercises[0]?.name ?? '');
  const [rating, setRating] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [record, setRecord] = useState<(SetRecord & { name: string }) | null>(null);
  const hideRecord = useCallback(() => setRecord(null), []);
  const toggle = useCallback((name: string) => setOpen((o) => (o === name ? '' : name)), []);
  useBack(rating ? () => setRating(false) : null);

  if (!active) return leaving ? <View style={styles.root} /> : <Redirect href="/workouts" />;
  const sets = setCount(active.exercises);
  const running = active.resumedAt !== null;
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/workouts'));

  const finish = (effort: number) => {
    setLeaving(true);
    const id = finishWorkout(effort);
    router.replace({ pathname: '/history/[id]', params: { id: id ?? '' } });
    void sync();
  };

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.md }]}>
      <LightStatusBar />
      <View style={styles.header}>
        <IconButton name={rating ? 'arrow-back' : 'chevron-down'} label={rating ? 'Back to exercises' : 'Minimise workout'}
          bg={colors.panelRaised} color={colors.onPanel} onPress={() => (rating ? setRating(false) : goBack())} />
        <View style={{ flex: 1 }}>
          <T variant="heading" color={colors.onPanel} numberOfLines={1}>{active.title}</T>
          <T variant="small" color={colors.onPanelMuted}>{running ? `${sets} ${sets === 1 ? 'set' : 'sets'} logged` : 'Paused'}</T>
        </View>
        <Clock />
        <IconButton name={running ? 'pause' : 'play'} label={running ? 'Pause timer' : 'Resume timer'} bg={colors.onPanel} color={colors.onFill} onPress={toggleClock} />
      </View>

      <SyncNote />
      {rating ? (
        <ScrollView contentContainerStyle={styles.content}>
          <T variant="title" color={colors.onPanel}>How hard was that?</T>
          {efforts.map(([value, label, detail]) => (
            <Pressable key={value} accessibilityRole="button" onPress={() => {
              complete();
              finish(value);
            }}
              style={({ pressed }) => [styles.effort, pressed && { opacity: 0.75 }]}>
              <T variant="title" color={colors.light} style={{ width: 44 }}>{value}</T>
              <View style={{ flex: 1 }}>
                <T variant="label" color={colors.onPanel}>{label}</T>
                <T variant="small" color={colors.onPanelMuted}>{detail}</T>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      ) : (
        <>
          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
            {active.exercises.map((e) => <ExerciseCard key={e.name} exercise={e} open={open === e.name} sore={sore?.get(e.name)} onToggle={toggle} onRecord={setRecord} />)}
            <Button title="Add exercise" icon="add" bg={colors.panelRaised} color={colors.onPanel}
              onPress={() => router.push('/exercises?to=workout')} />
          </ScrollView>
          {record && <RecordBanner key={`${record.name}${record.part.kg}${record.part.reps}${record.part.seconds}`} record={record} onDone={hideRecord} />}
          <RatePrompt />
          <RestTimer />
          {sets > 0 ? (
            <Button title="Finish workout" onPress={() => setRating(true)} />
          ) : (
            <Button title="Discard workout" bg={colors.panelRaised} color={colors.onPanel} onPress={() => {
              remove();
              setLeaving(true);
              goBack();
              discardWorkout();
              void sync();
            }} />
          )}
        </>
      )}
    </View>
  );
}

/** On its own so the ticking clock redraws nothing else. */
function Clock() {
  const { colors } = useTheme();
  const active = useStore((s) => s.active);
  const now = useNow(500, active?.resumedAt != null);
  return (
    <T variant="heading" color={colors.onPanel} style={{ fontVariant: ['tabular-nums'] }}>
      {active ? clock(elapsedMs(active, now)) : ''}
    </T>
  );
}

/** Counts down after each set. The app's root ends the rest, so it works from any screen. */
function RestTimer() {
  const { colors } = useTheme();
  const styles = useStyles();
  const until = useStore((s) => s.active?.restUntil ?? null);
  const upNext = useStore((s) => s.active?.upNext);
  const now = useNow(250, until !== null);
  if (until === null) return null;
  return (
    <View style={styles.rest}>
      <View style={styles.restRow}>
        <View style={{ flex: 1 }}>
          <T variant="label" color={colors.onFill} style={{ fontVariant: ['tabular-nums'] }}>Rest {clock(Math.max(until - now, 0) + 999)}</T>
          {upNext && <T variant="small" color={colors.onFill} numberOfLines={1}>{upNext}</T>}
        </View>
        <Button title="+30 sec" bg={colors.mid} color={colors.onFill} style={styles.restAction} onPress={() => setRest(until + 30_000)} />
        <Button title="Skip" bg={colors.mid} color={colors.onFill} style={styles.restAction} onPress={() => setRest(null)} />
      </View>
      <View style={{ paddingRight: space.xl }}><AlertPrompt color={colors.onFill} /></View>
    </View>
  );
}

/** Cheers for a new record, then gets out of the way. */
function RecordBanner({ record, onDone }: { record: SetRecord & { name: string }; onDone: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 6, useNativeDriver: Platform.OS !== 'web' }).start();
    const id = setTimeout(onDone, 7000);
    return () => clearTimeout(id);
  }, [enter, onDone]);
  return (
    <Animated.View accessibilityLiveRegion="polite" style={{ opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }}>
      <Touch accessibilityRole="button" accessibilityHint="Closes this message" onPress={onDone} style={styles.record}>
        <Ionicons name="trophy" size={30} color={colors.onFill} />
        <View style={{ flex: 1 }}>
          <T variant="heading" color={colors.onFill}>New record! You’re going great.</T>
          <T variant="small" color={colors.onFill}>{record.name}: {describePart(record.part, weight.show)}, {recordText[record.kind]}</T>
        </View>
      </Touch>
    </Animated.View>
  );
}

/** Only says something when sets have been waiting for a while, which means there's no connection. */
function SyncNote() {
  const { colors } = useTheme();
  const styles = useStyles();
  const waiting = useStore((s) => s.setsWaiting > 0);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setStuck(waiting), waiting ? 6000 : 0);
    return () => clearTimeout(id);
  }, [waiting]);
  if (!waiting || !stuck) return null;
  return (
    <View style={styles.offline}>
      <Ionicons name="cloud-offline-outline" size={18} color={colors.onPanelMuted} />
      <T variant="small" color={colors.onPanelMuted} style={{ flex: 1 }}>No connection. Your sets are saved on this phone and will sync later.</T>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.panel, paddingHorizontal: space.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  content: { paddingVertical: space.xl, gap: space.md },
  rest: { backgroundColor: colors.mid, borderRadius: radius.lg, paddingLeft: space.xl, paddingVertical: space.xs, marginBottom: space.md },
  restRow: { flexDirection: 'row', alignItems: 'center' },
  record: { flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, marginBottom: space.md, borderRadius: radius.lg, backgroundColor: colors.accent },
  offline: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.md },
  restAction: { minHeight: 48, paddingHorizontal: space.md },
  effort: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 76, paddingHorizontal: space.lg,
    borderRadius: radius.md, backgroundColor: colors.panelRaised,
  },
}));
