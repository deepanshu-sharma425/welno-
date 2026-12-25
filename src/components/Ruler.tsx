import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { tap, tick } from '@/lib/haptics';
import { makeStyles, space, useTheme } from '@/theme';
import { IconButton, T } from './ui';

const GAP = 12;
const AHEAD = 4;

type Props = {
  label: string;
  /** Number of marks. Values are mark indexes, from 0 to count - 1. */
  count: number;
  /** Marks between two numbered ones. */
  every: number;
  value: number;
  /** The big reading, and the number under a long mark. */
  format: (index: number) => string;
  mark: (index: number) => string;
  /** Called once the dial comes to rest. */
  onChange: (index: number) => void;
  /** Report every mark as it passes, for screens with their own save button. */
  live?: boolean;
  /** What the two buttons are called, when "less" and "more" don't suit. */
  buttons?: readonly [back: string, on: string];
};

/** A dial to flick through, with a light tick at every mark. */
export function Ruler({ label, count, every, value, format, mark, onChange, live = false, buttons = [`Less ${label.toLowerCase()}`, `More ${label.toLowerCase()}`] }: Props) {
  const { colors } = useTheme();
  const { width: screen } = useWindowDimensions();
  const styles = useStyles();
  const scroller = useRef<ScrollViewInstance>(null);
  const [width, setWidth] = useState(0);
  const [start] = useState(value);
  const [shown, setShown] = useState(value);
  const at = useRef(value);
  const saved = useRef(value);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const save = useRef(onChange);
  useEffect(() => {
    save.current = onChange;
  });

  const commit = useCallback(() => {
    clearTimeout(settle.current);
    if (at.current === saved.current) return;
    saved.current = at.current;
    save.current(at.current);
  }, []);
  // Follow changes made elsewhere, such as a restored backup.
  useEffect(() => {
    if (value === saved.current) return;
    saved.current = value;
    scroller.current?.scrollTo({ x: value * GAP, animated: false });
  }, [value]);
  // Leaving the screen mid-spin keeps the last reading.
  useEffect(() => commit, [commit]);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    // On the web, a dial that was just hidden or removed still reports once more, with no width and a position of 0.
    if (!e.nativeEvent.layoutMeasurement.width) return;
    const index = Math.min(Math.max(Math.round(e.nativeEvent.contentOffset.x / GAP), 0), count - 1);
    clearTimeout(settle.current);
    settle.current = setTimeout(commit, 160);
    if (index === at.current) return;
    at.current = index;
    tick(index % every === 0);
    setShown(index);
    if (live) commit();
  };
  const nudge = (by: 1 | -1) => {
    const index = Math.min(Math.max(at.current + by, 0), count - 1);
    if (index === at.current) return;
    at.current = index;
    setShown(index);
    tap();
    scroller.current?.scrollTo({ x: index * GAP, animated: false });
    commit();
  };

  // Only the marks near the middle exist, so long scales cost no more than short ones.
  const chunk = Math.floor(shown / every);
  const span = Math.max(AHEAD, Math.ceil((width / 2 + 200) / (every * GAP)));
  const first = Math.max(0, chunk - span);
  const chunks = Array.from({ length: Math.min(Math.ceil(count / every), chunk + span + 1) - first }, (_, i) => first + i);

  return (
    <View style={{ gap: space.md }}>
      <View style={styles.top}>
        <IconButton name="remove" label={buttons[0]} bg={colors.bg} disabled={shown <= 0} onPress={() => nudge(-1)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T variant="small" color={colors.muted}>{label}</T>
          <T variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: Math.min(32, screen / 12) }}>{format(shown)}</T>
        </View>
        <IconButton name="add" label={buttons[1]} bg={colors.bg} disabled={shown >= count - 1} onPress={() => nudge(1)} />
      </View>
      <View
        accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: format(shown) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => nudge(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={styles.dial}
      >
        {width > 0 && (
          <ScrollView
            ref={scroller} horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled
            contentOffset={{ x: start * GAP, y: 0 }} onLayout={() => scroller.current?.scrollTo({ x: saved.current * GAP, animated: false })}
            snapToInterval={GAP} decelerationRate="normal" scrollEventThrottle={16} onScroll={onScroll}
          >
            <View style={{ width: (count - 1) * GAP + width, height: 72 }}>
              {chunks.map((c) => (
                <Marks key={c} left={width / 2 + c * every * GAP} text={mark(c * every)} count={Math.min(every, count - c * every)} />
              ))}
            </View>
          </ScrollView>
        )}
        <View style={styles.needle} />
      </View>
    </View>
  );
}

const Marks = memo(function Marks({ left, text, count }: { left: number; text: string; count: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.marks, { left }]}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={[styles.mark, { left: i * GAP - 1, height: i === 0 ? 34 : 18, backgroundColor: i === 0 ? colors.ink : colors.muted }]} />
      ))}
      <T variant="small" color={colors.muted} style={styles.number}>{text}</T>
    </View>
  );
});

const useStyles = makeStyles(({ colors }) => ({
  top: { flexDirection: 'row', alignItems: 'center' },
  dial: { height: 72, overflow: 'hidden' },
  marks: { position: 'absolute', top: 0, height: 72 },
  mark: { position: 'absolute', top: 8, width: 2, borderRadius: 1 },
  number: { position: 'absolute', top: 48, left: -30, width: 60, textAlign: 'center' },
  needle: { position: 'absolute', top: 0, left: '50%', marginLeft: -2, width: 4, height: 46, borderRadius: 2, backgroundColor: colors.accent, pointerEvents: 'none' },
}));
