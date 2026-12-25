import { memo, useMemo } from 'react';
import { SectionList, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Card, IconButton, T } from '@/components/ui';
import { light } from '@/lib/device';
import { shortDate, useWeight } from '@/lib/format';
import { remove } from '@/lib/haptics';
import { weighInsByMonth, type WeighIn } from '@/lib/insights';
import { deleteWeighIn, useStore } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/theme';

const longDate = (at: number) => new Date(at).toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' });
const monthName = (at: number) => new Date(at).toLocaleDateString('en', { month: 'long', year: 'numeric' });
/** "+0.4 kg", or "same" when it rounds to nothing. */
const moved = (kg: number, show: (kg: number) => string) => (show(Math.abs(kg)).startsWith('0 ') ? 'same' : `${kg > 0 ? '+' : '−'}${show(Math.abs(kg))}`);

/** Every weight ever logged and the day it was logged on, newest first. */
export default function WeighInsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const weight = useWeight();
  const weights = useStore((s) => s.profile.weights);
  const months = useMemo(() => weighInsByMonth(weights), [weights]);
  const all = useMemo(() => months.flatMap((m) => m.data), [months]);
  const first = all.at(-1);

  return (
    <SectionList
      style={{ backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: space.xl, paddingTop: insets.top + space.lg, paddingBottom: insets.bottom + space.xxl }}
      showsVerticalScrollIndicator={false} stickySectionHeadersEnabled={false} initialNumToRender={14} windowSize={light ? 5 : 9}
      sections={months} keyExtractor={(w) => w.day}
      ListHeaderComponent={
        <View style={{ gap: space.xl }}>
          <View style={styles.header}>
            <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/weight'))} />
            <T variant="title" style={{ flex: 1 }}>Weight history</T>
          </View>
          {first && all.length > 1 && (
            <Card style={{ gap: space.lg }}>
              <View>
                <T variant="small" color={colors.muted}>Since {longDate(first.at)}</T>
                <T variant="title">{moved(all[0].kg - first.kg, weight.show)}</T>
                <T color={colors.muted}>{weight.show(first.kg)} then, {weight.show(all[0].kg)} now</T>
              </View>
              <View style={styles.header}>
                <Fact label="Lowest" value={weight.show(Math.min(...all.map((w) => w.kg)))} />
                <Fact label="Highest" value={weight.show(Math.max(...all.map((w) => w.kg)))} />
                <Fact label="Weigh-ins" value={String(all.length)} />
              </View>
            </Card>
          )}
        </View>
      }
      renderSectionHeader={({ section }) => (
        <View style={styles.month}>
          <T variant="heading" style={{ flex: 1 }}>{monthName(section.at)}</T>
          <T variant="small" color={colors.muted}>Average {weight.show(section.average)}</T>
        </View>
      )}
      renderItem={({ item, index, section }) => (
        <Row item={item} top={index === 0} bottom={index === section.data.length - 1} only={all.length === 1} kg={weight.show(item.kg)}
          change={item.change === null ? 'First weigh-in' : moved(item.change, weight.show)} />
      )}
      ListEmptyComponent={<T color={colors.muted} style={{ marginTop: space.xl }}>Nothing logged yet. Save today’s weight and it will show here with its date.</T>}
    />
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1 }}>
      <T variant="small" color={colors.muted}>{label}</T>
      <T variant="label" numberOfLines={1}>{value}</T>
    </View>
  );
}

const Row = memo(function Row({ item, top, bottom, only, kg, change }: { item: WeighIn; top: boolean; bottom: boolean; only: boolean; kg: string; change: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.row, top ? styles.top : styles.divider, bottom && styles.bottom]}>
      <View style={{ flex: 1 }}>
        <T variant="label">{kg}</T>
        <T variant="small" color={colors.muted}>{shortDate(item.at)}</T>
      </View>
      <T variant="small" color={colors.muted}>{change}</T>
      {/* The last one left is the current weight, so it stays. */}
      {!only && <IconButton name="trash-outline" label={`Delete weigh-in from ${shortDate(item.at)}`} bg={colors.bg} onPress={() => {
        remove();
        deleteWeighIn(item.day);
      }} />}
    </View>
  );
});

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  month: { flexDirection: 'row', alignItems: 'baseline', gap: space.md, marginTop: space.xl, marginBottom: space.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingVertical: space.sm, paddingHorizontal: space.xl, backgroundColor: colors.surface },
  top: { borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  bottom: { borderBottomLeftRadius: radius.lg, borderBottomRightRadius: radius.lg },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
}));
