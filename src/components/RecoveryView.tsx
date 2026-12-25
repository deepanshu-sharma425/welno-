import { useMemo, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { hours, number } from '@/lib/format';
import { tap } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import { fatigue, hottest, muscleNames, muscleStatus, recovery, type Muscle, type MuscleStatus } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { BodyModel } from './BodyModel';
import { HeatBody, HeatLegend } from './HeatBody';
import { Card, IconButton, Segments, T } from './ui';

const options = ['Now', '+12 h', '+24 h', '+48 h'] as const;
export type When = (typeof options)[number];
/** Hours from now. */
export const ahead: Record<When, number> = { Now: 0, '+12 h': 12, '+24 h': 24, '+48 h': 48 };

const ago = (h: number) => (h < 1 ? 'just now' : h < 48 ? `${Math.round(h)} h ago` : `${Math.round(h / 24)} days ago`);
const worked = ({ sets, since }: MuscleStatus) =>
  since === null ? 'Not trained yet' : `${sets ? `${number(sets, 1)} ${sets === 1 ? 'set' : 'sets'} this week` : 'No sets this week'}, last ${ago(since)}`;

export function RecoveryView({ when, onWhen }: { when: When; onWhen: (w: When) => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width } = useWindowDimensions();
  const sessions = useStore((s) => s.sessions);
  const now = useNow(60_000);
  const [picked, setPicked] = useState<Muscle | null>(null);
  const [flat, setFlat] = useState(false);
  const [broken, setBroken] = useState(false);

  // The order and the work done stay as they are now, so each bar can be seen filling up.
  const today = useMemo(() => muscleStatus(sessions, now), [sessions, now]);
  const later = useMemo(() => new Map(recovery(sessions, now + ahead[when] * 3_600_000).map((r) => [r.muscle, r])), [sessions, now, when]);
  const heat = useMemo(() => fatigue([...later.values()]), [later]);
  const names = hottest(heat, 4);
  const map = flat || broken;

  return (
    <>
      <Segments options={options} value={when} onChange={onWhen} />
      <Card style={map ? { gap: space.lg } : styles.panel}>
        {map ? <HeatBody heat={heat} /> : (
          <BodyModel heat={heat} picked={picked} size={Math.min(width - space.xl * 2, 380)} onFail={() => setBroken(true)}
            label={names.length ? `3D body. Most tired: ${names.join(', ')}` : '3D body. Every muscle has recovered'} />
        )}
        <View style={map ? undefined : styles.legend}><HeatLegend low="Recovered" high="Tired" dark={!map} /></View>
        {!broken && (
          <View style={styles.switch}>
            <IconButton name={flat ? 'cube-outline' : 'map-outline'} label={flat ? 'Show the 3D body' : 'Show front and back'} bg={flat ? colors.bg : colors.panelRaised}
              color={flat ? colors.ink : colors.onPanel} onPress={() => setFlat(!flat)} />
          </View>
        )}
      </Card>
      <Card style={{ paddingVertical: space.sm }}>
        {today.map((s, i) => <Row key={s.muscle} status={s} later={later.get(s.muscle)} divider={i > 0} picked={picked === s.muscle} onPick={setPicked} />)}
      </Card>
      <T variant="small" color={colors.muted}>
        Based on your sets and typical recovery times, such as 48 hours for chest and 72 for legs after hard sets. Lighter work
        recovers sooner, and a set that only helps a muscle counts as half. If one still feels sore, give it longer.
      </T>
    </>
  );
}

function Row({ status, later, divider, picked, onPick }: {
  status: MuscleStatus; later?: { recovered: number; hoursLeft: number }; divider: boolean; picked: boolean; onPick: (m: Muscle | null) => void;
}) {
  const { colors, heat } = useTheme();
  const styles = useStyles();
  const { muscle } = status;
  const { recovered, hoursLeft } = later ?? { recovered: 1, hoursLeft: 0 };
  const state = hoursLeft > 0 ? `${Math.floor(recovered * 100)}%, ${hours(hoursLeft)} left` : 'Ready';
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: picked }} accessibilityLabel={`${muscleNames[muscle]}, ${state}. ${worked(status)}`}
      accessibilityHint="Shows it on the body" style={[styles.row, divider && styles.divider]}
      onPress={() => {
        tap();
        onPick(picked ? null : muscle);
      }}>
      <View style={styles.line}>
        <View style={[styles.dot, picked && { backgroundColor: colors.accent }]} />
        <T variant="label" style={{ flex: 1 }}>{muscleNames[muscle]}</T>
        <T variant="small" color={hoursLeft > 0 ? colors.muted : colors.ink}>{state}</T>
      </View>
      {(hoursLeft > 0 || status.hoursLeft > 0) && (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.max(recovered * 100, 3)}%`, backgroundColor: hoursLeft > 0 ? heat(0.33 + (1 - recovered) * 0.5) : colors.mid }]} />
        </View>
      )}
      <T variant="small" color={colors.muted}>{worked(status)}</T>
    </Pressable>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  panel: { backgroundColor: colors.panel, alignItems: 'center', padding: 0, overflow: 'hidden' },
  legend: { alignSelf: 'stretch', paddingHorizontal: space.xl, paddingBottom: space.xl, paddingTop: space.sm },
  switch: { position: 'absolute', top: space.lg, right: space.lg },
  row: { gap: space.sm, paddingVertical: space.md, minHeight: 64, justifyContent: 'center' },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
  line: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.sunken },
  track: { height: 10, borderRadius: radius.pill, backgroundColor: colors.bg, overflow: 'hidden' },
  fill: { height: 10, borderRadius: radius.pill },
}));
