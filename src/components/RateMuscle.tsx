import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { isRated, recentlyTrained, setChange, toRate, trained } from '@/lib/adapt';
import { syncSoon } from '@/lib/api';
import { success } from '@/lib/haptics';
import { rateMuscle, useStore } from '@/lib/store';
import { muscleNames, pumps, soreness, workloads, type Muscle, type Rating, type Session } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { Button, Card, IconButton, Segments, T } from './ui';

const outcome = (r?: Rating) => ({ [-1]: 'one set fewer', 0: 'the same sets', 1: 'one more set' })[setChange(r)];

/** The two questions, for the workout screen when `dark` and for normal surfaces otherwise. */
function Questions({ rating, onRate, dark }: { rating?: Rating; onRate: (r: Rating) => void; dark?: boolean }) {
  const { colors } = useTheme();
  const color = dark ? colors.onPanelMuted : colors.muted;
  return (
    <>
      <View style={{ gap: space.xs }}>
        <T variant="small" color={color}>How was the pump?</T>
        <Segments dark={dark} options={pumps} value={rating?.pump ?? null} onChange={(pump) => onRate({ pump })} />
      </View>
      <View style={{ gap: space.xs }}>
        <T variant="small" color={color}>How was the amount of work?</T>
        <Segments dark={dark} options={workloads} value={rating?.work ?? null} onChange={(work) => onRate({ work })} />
      </View>
    </>
  );
}

/** Asks about each muscle as soon as its last set is done, then says what the answers mean for next time. */
export function RatePrompt() {
  const { colors } = useTheme();
  const styles = useStyles();
  const exercises = useStore((s) => s.active?.exercises);
  const feedback = useStore((s) => s.active?.feedback);
  const [skipped, setSkipped] = useState<Muscle[]>([]);
  const [answered, setAnswered] = useState<Muscle | null>(null);
  useEffect(() => {
    if (!answered) return;
    const id = setTimeout(() => setAnswered(null), 4000);
    return () => clearTimeout(id);
  }, [answered]);

  const asking = exercises ? toRate(exercises.filter((e) => !skipped.includes(e.primary[0])), feedback) : null;
  const muscle = answered ?? asking;
  if (!muscle) return null;
  const rating = feedback?.[muscle];
  return (
    <View style={styles.panel} accessibilityLiveRegion="polite">
      <View style={styles.row}>
        <T variant="label" color={colors.onPanel} style={{ flex: 1 }}>
          {answered ? `Next time: ${outcome(rating)} for ${muscleNames[muscle].toLowerCase()}` : `${muscleNames[muscle]} done`}
        </T>
        <IconButton name="close" label={answered ? 'Close' : 'Skip these questions'} bg={colors.panelRaised} color={colors.onPanel}
          onPress={() => (answered ? setAnswered(null) : setSkipped([...skipped, muscle]))} />
      </View>
      {!answered && (
        <Questions dark rating={rating} onRate={(r) => {
          rateMuscle(muscle, r);
          if (!isRated({ ...rating, ...r })) return;
          success();
          setAnswered(muscle);
        }} />
      )}
    </View>
  );
}

/** Asked before the first set, because only now can anyone say how they recovered from last time. */
export function SorePrompt({ muscle }: { muscle: Muscle }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <T variant="small" color={colors.onPanelMuted}>{muscleNames[muscle]}: sore from last time?</T>
      <Segments dark options={soreness} value={null} onChange={(sore) => rateMuscle(muscle, { sore })} />
    </View>
  );
}

/** The exercise to ask about soreness on, for each muscle that has something to remember and hasn't been asked about. */
export function soreOn(active: Pick<Session, 'exercises' | 'feedback'>, sessions: Session[], now: number) {
  const seen = new Set<Muscle>();
  const ask = new Map<string, Muscle>();
  for (const e of active.exercises) {
    const [muscle] = e.primary;
    if (e.kind !== 'reps' || !muscle || seen.has(muscle)) continue;
    seen.add(muscle);
    if (!e.sets.length && !active.feedback?.[muscle]?.sore && recentlyTrained(muscle, sessions, now)) ask.set(e.name, muscle);
  }
  return ask;
}

/** Every muscle in a finished workout with what its rating changes. Tap one to rate it or think again. */
export function MuscleRatings({ session }: { session: Session }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [open, setOpen] = useState<Muscle | null>(null);
  const muscles = trained(session.exercises);
  if (!muscles.length) return null;
  return (
    <Card style={{ gap: space.md }}>
      <View>
        <T variant="heading">How each muscle felt</T>
        <T variant="small" color={colors.muted}>{session.planId ? 'This sets how many sets you get next time.' : 'The workout builder uses this to set how many sets you get.'}</T>
      </View>
      {muscles.map((m) => {
        const rating = session.feedback?.[m];
        return (
          <View key={m} style={{ gap: space.md }}>
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <T variant="label">{muscleNames[m]}</T>
                <T variant="small" color={colors.muted}>{isRated(rating) ? `Next time: ${outcome(rating)}` : 'Not rated yet'}</T>
              </View>
              <Button title={open === m ? 'Done' : isRated(rating) ? 'Change' : 'Rate'} bg={colors.bg} style={styles.small} onPress={() => setOpen(open === m ? null : m)} />
            </View>
            {open === m && (
              <Questions rating={rating} onRate={(r) => {
                rateMuscle(m, r, session.id);
                syncSoon();
              }} />
            )}
          </View>
        );
      })}
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  panel: { gap: space.md, padding: space.lg, marginBottom: space.md, borderRadius: radius.lg, backgroundColor: colors.panelRaised },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  small: { minHeight: 46, paddingHorizontal: space.lg },
}));
