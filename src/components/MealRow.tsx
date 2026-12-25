import { View } from 'react-native';
import { number } from '@/lib/format';
import { mealTotal, type SavedMeal } from '@/lib/meals';
import { makeStyles, space, useTheme } from '@/theme';
import { IconButton, T } from './ui';

/** A saved meal with a button that logs all of it. */
export function MealRow({ meal, divider, onLog, onDelete }: { meal: SavedMeal; divider: boolean; onLog: () => void; onDelete?: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { kcal, protein } = mealTotal(meal.items);
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <View style={{ flex: 1 }}>
        <T variant="label" numberOfLines={2}>{meal.name}</T>
        <T variant="small" color={colors.muted}>{number(Math.round(kcal))} kcal, {Math.round(protein)} g protein</T>
      </View>
      {onDelete && <IconButton name="trash-outline" label={`Delete ${meal.name}`} bg={colors.bg} onPress={onDelete} />}
      <IconButton name="add" label={`Log ${meal.name}`} bg={colors.accent} color={colors.onFill} onPress={onLog} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 68, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
}));
