import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Line as Rule, Path } from 'react-native-svg';
import { tap } from '@/lib/haptics';
import { space, useTheme } from '@/theme';
import { T } from './ui';

export type Point = { at: number; value: number };

const PAD = 10;
/** Line height of the numbers on the left. */
const TICK = 18;
/** More points than this are drawn as a plain line, or their markers would touch. */
const CROWDED = 20;
const steps = [0.5, ...[1, 10, 100, 1000, 10_000, 100_000].flatMap((n) => [n, 2 * n, 2.5 * n, 5 * n])];
/** Three or four round numbers that cover the data. */
function ticksFor(values: number[]) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const step = steps.find((s) => (Math.ceil(high / s) - Math.floor(low / s)) <= 3) ?? 1_000_000;
  const first = Math.floor(low / step);
  return Array.from({ length: Math.max(Math.ceil(high / step) - first, 1) + 1 }, (_, i) => (first + i) * step);
}
const day = (at: number) => new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric' });

/** A line over time. Tap or point anywhere to read the nearest value; it starts on the latest. */
export function TrendChart({ points, dots = [], goal, fromZero, show, caption, height = 170 }: {
  points: Point[];
  /** Single readings behind the line. */
  dots?: Point[];
  goal?: number;
  /** For totals, where the height of the line should match the size of the number. */
  fromZero?: boolean; show: (value: number) => string; caption: (p: Point) => string; height?: number;
}) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  /** Room on the left for the widest number, so the line never runs over them. */
  const [margin, setMargin] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const index = picked !== null && picked < points.length ? picked : points.length - 1;
  const selected = points[index];

  const ticks = ticksFor([...points, ...dots].map((p) => p.value).concat(goal ?? [], fromZero ? 0 : []));
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const all = [...points, ...dots].map((p) => p.at);
  const [from, to] = [Math.min(...all), Math.max(...all)];
  const x = (at: number) => margin + PAD + ((at - from) / (to - from || 1)) * (width - margin - PAD * 2);
  const y = (v: number) => PAD + (1 - (v - low) / (high - low)) * (height - PAD * 2);
  // Each point owns the space halfway to its neighbours, so the whole chart can be tapped.
  const edges = points.map((p, i) => (i === 0 ? 0 : (x(points[i - 1].at) + x(p.at)) / 2));

  return (
    <View style={{ gap: space.sm }}>
      <View>
        <T variant="small" color={colors.muted}>{caption(selected)}</T>
        <T variant="title">{show(selected.value)}</T>
      </View>
      <View style={{ height }} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        {width > 0 && ticks.map((t) => (
          <T key={t} variant="small" color={colors.muted} importantForAccessibility="no" style={[styles.tick, { top: y(t) - TICK / 2 }]}
            onLayout={(e) => {
              const wide = Math.ceil(e.nativeEvent.layout.width);
              setMargin((m) => Math.max(m, wide));
            }}>{show(t)}</T>
        ))}
        {margin > 0 && (
          <>
            <Svg width={width} height={height}>
              {ticks.map((t) => <Rule key={t} x1={margin} x2={width} y1={y(t)} y2={y(t)} stroke={colors.sunken} strokeWidth={1} />)}
              {goal !== undefined && <Rule x1={margin} x2={width} y1={y(goal)} y2={y(goal)} stroke={colors.accent} strokeWidth={2} strokeDasharray="2 6" strokeLinecap="round" />}
              {dots.map((d) => <Circle key={d.at} cx={x(d.at)} cy={y(d.value)} r={3} fill={colors.muted} opacity={0.4} />)}
              <Rule x1={x(selected.at)} x2={x(selected.at)} y1={PAD} y2={height - PAD} stroke={colors.muted} strokeWidth={1} />
              <Path d={`M${points.map((p) => `${x(p.at)} ${y(p.value)}`).join('L')}`} stroke={colors.ink} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" fill="none" />
              {points.map((p, i) => (i === index || points.length <= CROWDED) && (
                <Circle key={p.at} cx={x(p.at)} cy={y(p.value)} r={i === index ? 7 : 4.5} fill={i === index ? colors.accent : colors.ink} stroke={colors.surface} strokeWidth={2} />
              ))}
            </Svg>
            {points.map((p, i) => (
              <Pressable key={p.at} accessibilityRole="button" accessibilityState={{ selected: i === index }} accessibilityLabel={`${caption(p)}: ${show(p.value)}`}
                onPress={() => {
                  tap();
                  setPicked(i);
                }} onHoverIn={() => setPicked(i)}
                style={[styles.hit, { left: edges[i], width: (edges[i + 1] ?? width) - edges[i] }]} />
            ))}
          </>
        )}
      </View>
      <View style={[styles.dates, { marginLeft: margin }]}>
        <T variant="small" color={colors.muted}>{day(from)}</T>
        {day(to) !== day(from) && <T variant="small" color={colors.muted}>{day(to)}</T>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tick: { position: 'absolute', left: 0, lineHeight: TICK, paddingRight: 8, pointerEvents: 'none' },
  hit: { position: 'absolute', top: 0, bottom: 0 },
  dates: { flexDirection: 'row', justifyContent: 'space-between' },
});
