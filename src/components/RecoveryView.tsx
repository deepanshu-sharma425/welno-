import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { hours } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { useStore } from '@/lib/store';
import { fatigue, muscleNames, recovery } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { HeatBody, HeatLegend } from './HeatBody';
import { Card, Segments, T } from './ui';

const options = ['Now', '+12 h', '+24 h', '+48 h'] as const;
const ahead = { Now: 0, '+12 h': 12, '+24 h': 24, '+48 h': 48 };

export function RecoveryView() {
  const { colors, heat: heat_ } = useTheme();
  const styles = useStyles();
  const sessions = useStore((s) => s.sessions);
  const now = useNow(60_000);
  const [when, setWhen] = useState<(typeof options)[number]>('Now');

  const { heat, rows } = useMemo(() => {
    const later = recovery(sessions, now + ahead[when] * 3_600_000);
    return {
      heat: fatigue(later),
      // Keep every muscle that is tired now, so its bar can be seen filling up.
      rows: recovery(sessions, now).map((r) => later.find((l) => l.muscle === r.muscle) ?? { ...r, recovered: 1, hoursLeft: 0 }),
    };
  }, [sessions, now, when]);

  return (
    <>
      <Segments options={options} value={when} onChange={setWhen} />
      <Card style={{ gap: space.lg }}>
        <HeatBody heat={heat} />
        <HeatLegend low="Recovered" high="Tired" />
      </Card>
      {rows.length === 0 ? (
        <T color={colors.muted}>Every muscle is ready to train. After a workout, recovery times show up here.</T>
      ) : (
        <Card style={{ gap: space.lg }}>
          {rows.map((r) => (
            <View key={r.muscle} style={{ gap: space.xs }}
              accessible accessibilityLabel={`${muscleNames[r.muscle]}, ${Math.round(r.recovered * 100)}% recovered`}>
              <View style={styles.row}>
                <T variant="label" style={{ flex: 1 }}>{muscleNames[r.muscle]}</T>
                <T variant="small" color={colors.muted}>
                  {r.hoursLeft > 0 ? `${Math.floor(r.recovered * 100)}%, ${hours(r.hoursLeft)} left` : 'Ready'}
                </T>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, {
                  width: `${Math.max(r.recovered * 100, 3)}%`,
                  backgroundColor: r.hoursLeft > 0 ? heat_(0.33 + (1 - r.recovered) * 0.5) : colors.mid,
                }]} />
              </View>
            </View>
          ))}
        </Card>
      )}
      <T variant="small" color={colors.muted}>
        Based on typical recovery times, such as 48 hours for chest and 72 for legs after hard sets. Lighter work
        recovers sooner. If a muscle still feels sore, give it longer.
      </T>
    </>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: space.sm },
  track: { height: 12, borderRadius: radius.pill, backgroundColor: colors.bg, overflow: 'hidden' },
  fill: { height: 12, borderRadius: radius.pill },
}));
