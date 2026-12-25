import { memo, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { bodyBack } from 'react-native-body-highlighter/dist/assets/bodyBack';
import { bodyFront } from 'react-native-body-highlighter/dist/assets/bodyFront';
import { useReducedMotion } from '@/lib/hooks';
import { hottest, type Heat, type HeatFrame, type Muscle } from '@/lib/training';
import { radius, space, useTheme } from '@/theme';
import { IconButton, T } from './ui';

type Shape = { slug: string; d: string[] };
const toShapes = (parts: typeof bodyFront): Shape[] =>
  parts.map((p) => ({ slug: p.slug ?? '', d: [p.path?.common, p.path?.left, p.path?.right].flatMap((x) => x ?? []) }));
const front = toShapes(bodyFront);
const back = toShapes(bodyBack);

const MuscleShape = memo(function MuscleShape({ d, fill }: { d: string[]; fill: string }) {
  return d.map((path) => <Path key={path} d={path} fill={fill} />);
});

const Figure = ({ shapes, viewBox, heat }: { shapes: Shape[]; viewBox: string; heat: Heat }) => {
  const { colors, heat: colorOf } = useTheme();
  return (
    <Svg viewBox={viewBox} style={styles.figure}>
      {shapes.map(({ slug, d }) => (
        <MuscleShape key={slug} d={d} fill={slug === 'hair' ? colors.muted : colorOf(heat[slug === 'obliques' ? 'abs' : (slug as Muscle)] ?? 0)} />
      ))}
    </Svg>
  );
};

/** Front and back body map. Colours ease to the new values whenever `heat` changes. */
export function HeatBody({ heat, ms = 700 }: { heat: Heat; ms?: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState<Heat>({});
  const current = useRef<Heat>({});

  useEffect(() => {
    if (reduced === null) return;
    const from = current.current;
    const muscles = [...new Set([...Object.keys(from), ...Object.keys(heat)])] as Muscle[];
    let start: number | null = null;
    let id = requestAnimationFrame(function step(time) {
      start ??= time;
      const t = reduced ? 1 : Math.min((time - start) / ms, 1);
      const eased = 1 - (1 - t) ** 3;
      current.current = Object.fromEntries(
        muscles.map((m) => [m, (from[m] ?? 0) + ((heat[m] ?? 0) - (from[m] ?? 0)) * eased]));
      setShown(current.current);
      if (t < 1) id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [heat, ms, reduced]);

  const names = hottest(heat, 4);
  return (
    <View accessible accessibilityRole="image"
      accessibilityLabel={names.length ? `Body map. Most worked: ${names.join(', ')}` : 'Body map. Nothing highlighted'}
      style={styles.pair}>
      <Figure shapes={front} viewBox="40 60 644 1310" heat={shown} />
      <Figure shapes={back} viewBox="764 60 644 1310" heat={shown} />
    </View>
  );
}

const NONE: Heat = {};

/** Replays a workout, lighting up muscles one exercise at a time. */
export function HeatReplay({ frames }: { frames: HeatFrame[] }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(-1);
  const last = frames.length - 1;
  const at = reduced ? last : index;

  useEffect(() => {
    if (reduced !== false || index >= last) return;
    const id = setTimeout(() => setIndex(index + 1), index < 0 ? 350 : 1000);
    return () => clearTimeout(id);
  }, [index, last, reduced]);

  const done = at >= last;
  return (
    <View style={{ gap: space.lg }}>
      <View style={styles.caption}>
        <View style={{ flex: 1 }}>
          <T variant="heading" numberOfLines={1}>{done ? 'Muscles worked' : (frames[at]?.label ?? 'Muscles worked')}</T>
          <T variant="small" color={colors.muted}>
            {done ? hottest(frames[last]?.heat ?? NONE).join(', ') : `Exercise ${Math.max(at + 1, 1)} of ${frames.length}`}
          </T>
        </View>
        {!reduced && <IconButton name="refresh" label="Replay muscle map" bg={colors.bg} onPress={() => setIndex(-1)} />}
      </View>
      <HeatBody heat={frames[at]?.heat ?? NONE} />
      <HeatLegend low="Light" high="Hard" />
    </View>
  );
}

/** `dark` is for panels that are always dark. */
export function HeatLegend({ low, high, dark }: { low: string; high: string; dark?: boolean }) {
  const { colors, heat, panelHeat } = useTheme();
  const color = dark ? colors.onPanelMuted : colors.muted;
  return (
    <View style={styles.legend}>
      <T variant="small" color={color}>{low}</T>
      <View style={styles.ramp}>
        {Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: (dark ? panelHeat : heat)(i / 11) }} />)}
      </View>
      <T variant="small" color={color}>{high}</T>
    </View>
  );
}

const styles = StyleSheet.create({
  pair: { flexDirection: 'row', justifyContent: 'center', gap: space.md },
  figure: { flex: 1, maxWidth: 170, aspectRatio: 644 / 1310 },
  caption: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  legend: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  ramp: { flex: 1, height: 10, borderRadius: radius.pill, overflow: 'hidden', flexDirection: 'row' },
});
