import { useMemo } from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { number } from '@/lib/format';
import { calorieState, meals, total, type FoodEntry } from '@/lib/nutrition';
import { useStore } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { Card, T } from './ui';

const NONE: FoodEntry[] = [];
const macros = [['Protein', 'protein'], ['Carbs', 'carbs'], ['Fat', 'fat']] as const;

export function FoodSummary({ day }: { day: string }) {
  const { colors, data } = useTheme();
  const styles = useStyles();
  const entries = useStore((s) => s.food[day] ?? NONE);
  const goals = useStore((s) => s.foodGoals);
  const eaten = useMemo(() => total(entries), [entries]);
  const { level, left, over, percent } = calorieState(eaten.kcal, goals.kcal);
  const biggest = useMemo(() => meals.map((meal) => ({ meal, kcal: total(entries.filter((e) => e.meal === meal)).kcal })).sort((a, b) => b.kcal - a.kcal)[0], [entries]);
  const protein = Math.round(goals.protein - eaten.protein);
  return (
    <Card style={{ gap: space.lg }}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <T variant="small" color={colors.muted}>Eaten of {number(goals.kcal)}</T>
          <T variant="title" color={over ? colors.over : colors.ink}>{number(Math.round(eaten.kcal))}<T color={colors.muted}> kcal</T></T>
        </View>
        <View>
          <T variant={over ? 'label' : 'body'} color={over ? colors.over : colors.muted} style={{ textAlign: 'right' }}>{over ? `${number(over)} kcal over` : `${number(left)} kcal left`}</T>
          <T color={colors.muted} style={{ textAlign: 'right' }}>{protein > 0 ? `${number(protein)} g protein left` : 'Protein goal reached'}</T>
        </View>
      </View>
      <Bar value={eaten.kcal / goals.kcal} color={colors[level]} />
      {over > 0 && (
        <View style={styles.alert} accessibilityRole="alert">
          <Ionicons name="alert-circle" size={24} color={colors.over} />
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="label" color={colors.over}>Calorie goal exceeded</T>
            <T variant="small">{number(over)} kcal more than your {number(goals.kcal)} kcal goal, {percent < 1 ? 'less than 1' : percent}% over. {biggest.meal} was the biggest part, at {number(Math.round(biggest.kcal))} kcal.</T>
          </View>
        </View>
      )}
      <View style={styles.macros}>
        {macros.map(([label, key]) => (
          <View key={key} style={{ flex: 1, gap: space.xs }}>
            <T variant="small" color={colors.muted}>{label}</T>
            <T variant="label" color={key !== 'protein' && Math.round(eaten[key]) > goals[key] ? colors.over : colors.ink}>{Math.round(eaten[key])}<T variant="small" color={colors.muted}>/{goals[key]} g</T></T>
            <Bar value={eaten[key] / goals[key]} color={data[key]} />
          </View>
        ))}
      </View>
    </Card>
  );
}

const Bar = ({ value, color }: { value: number; color: string }) => {
  const styles = useStyles();
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.min(Math.max(value, 0), 1) * 100}%`, backgroundColor: color }]} />
    </View>
  );
};

const useStyles = makeStyles(({ colors }) => ({
  head: { flexDirection: 'row', alignItems: 'flex-end' },
  alert: { flexDirection: 'row', gap: space.md, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.overTint },
  macros: { flexDirection: 'row', gap: space.md },
  track: { height: 10, borderRadius: radius.pill, backgroundColor: colors.bg, overflow: 'hidden' },
  fill: { height: 10, borderRadius: radius.pill },
}));
