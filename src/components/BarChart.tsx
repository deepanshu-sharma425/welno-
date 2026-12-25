import { Pressable, StyleSheet, View } from 'react-native';
import { tap } from '@/lib/haptics';
import { radius, space, useTheme } from '@/theme';
import { T } from './ui';

export type Bar = { label: string; value: number; description: string };

/** Tappable bars, scaled from zero to the largest value. */
export function BarChart({ bars, selected, onSelect, color, height = 180 }: {
  bars: Bar[]; selected: number; onSelect: (i: number) => void; color: string; height?: number;
}) {
  const { colors, vivid } = useTheme();
  const max = Math.max(...bars.map((b) => b.value), 1);
  return (
    <View style={styles.row}>
      {bars.map((b, i) => (
        <Pressable
          key={i}
          accessibilityRole="button"
          accessibilityLabel={b.description}
          accessibilityState={{ selected: i === selected }}
          onPress={() => {
            tap();
            onSelect(i);
          }}
          style={styles.column}
        >
          <View style={{ height, justifyContent: 'flex-end' }}>
            <View
              style={{
                height: Math.max((b.value / max) * height, 6),
                borderRadius: radius.sm,
                backgroundColor: vivid || i === selected ? color : colors.mid, opacity: vivid && i !== selected ? 0.45 : 1,
              }}
            />
          </View>
          <T variant="small" color={i === selected ? colors.ink : colors.muted} style={styles.label}>
            {b.label}
          </T>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: space.sm },
  column: { flex: 1, gap: space.sm },
  label: { textAlign: 'center', fontSize: 12, letterSpacing: -0.2 },
});
