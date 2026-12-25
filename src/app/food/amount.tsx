import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Field } from '@/components/Field';
import { Button, Card, IconButton, Screen, T, Touch } from '@/components/ui';
import { sync } from '@/lib/api';
import { useFoodIndex } from '@/lib/foods';
import { number } from '@/lib/format';
import { remove, success } from '@/lib/haptics';
import { calorieState, GRAMS, macrosFor, meals, total, type Food, type FoodEntry, type Meal } from '@/lib/nutrition';
import { deleteEntry, saveEntry, useStore } from '@/lib/store';
import { makeStyles, radius, space, useTheme } from '@/theme';

export default function AmountScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { day = '', name, meal, entry: id } = useLocalSearchParams<{ day: string; name?: string; meal?: string; entry?: string }>();
  const log = useStore((s) => s.food);
  const index = useFoodIndex();
  const entry = log[day]?.find((e) => e.id === id);
  // Recent foods may no longer be in the library, so look in the log as well.
  const food = useMemo(() => entry?.food ?? index?.find((f) => f.food.name === name)?.food
    ?? Object.values(log).flat().find((e) => e.food.name === name)?.food, [entry, index, name, log]);
  const [leaving, setLeaving] = useState(false);

  if (leaving) return null;
  if (!food) return id || index ? <Redirect href="/food" /> : <View style={styles.loading}><ActivityIndicator color={colors.ink} /></View>;
  return <Editor food={food} day={day} entry={entry} meal={meals.find((m) => m === meal) ?? 'Snacks'} onLeave={() => setLeaving(true)} />;
}

function Editor({ food, day, meal, entry, onLeave }: { food: Food; day: string; meal: Meal; entry?: FoodEntry; onLeave: () => void }) {
  const { colors, panelData } = useTheme();
  const styles = useStyles();
  const options = [...food.portions, GRAMS];
  const [portion, setPortion] = useState(entry?.portion ?? options[0]);
  const [amount, setAmount] = useState(String(entry?.count ?? (options[0] === GRAMS ? 100 : 1)));
  const count = Number(amount.replace(',', '.'));
  const grams = portion.grams * count;
  const valid = count > 0 && grams <= 5000;
  const macros = macrosFor(food, valid ? grams : 0);
  const goal = useStore((s) => s.foodGoals.kcal);
  const others = useStore((s) => s.food[day]);
  const { left, over } = calorieState(total((others ?? []).filter((e) => e.id !== entry?.id)).kcal + macros.kcal, goal);

  const leave = (action: () => void) => {
    onLeave();
    router.dismissTo({ pathname: '/food', params: { day } });
    action();
    void sync();
  };
  const nudge = (d: 1 | -1) => {
    const step = portion.label === 'g' ? 10 : 0.5;
    setAmount(String(Math.max(step, Math.round(((count || 0) + d * step) * 100) / 100)));
  };

  return (
    <Screen bottomInset>
      <View style={styles.row}>
        <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/food'))} />
        <T variant="heading" style={{ flex: 1 }}>{entry ? 'Edit food' : `Add to ${meal.toLowerCase()}`}</T>
        {entry && <IconButton name="trash-outline" label="Delete from log" onPress={() => {
          remove();
          leave(() => deleteEntry(day, entry.id));
        }} />}
      </View>
      <T variant="title">{food.name}</T>
      <Card style={{ gap: space.lg, backgroundColor: colors.panel }}>
        <T variant="display" color={colors.onPanel}>{number(Math.round(macros.kcal))}<T color={colors.onPanelMuted}> kcal</T></T>
        {valid && <T variant={over ? 'label' : 'body'} color={over ? colors.onPanelOver : colors.onPanelMuted}>{over ? `Puts this day ${number(over)} kcal over your ${number(goal)} kcal goal` : `${number(left)} kcal left for the day after this`}</T>}
        <View style={styles.row}>
          {([['Protein', macros.protein, panelData.protein], ['Carbs', macros.carbs, panelData.carbs], ['Fat', macros.fat, panelData.fat]] as const).map(([label, value, color]) => (
            <View key={label} style={{ flex: 1 }}>
              <View style={{ height: 6, borderRadius: 3, marginRight: space.md, marginBottom: space.sm, backgroundColor: color }} />
              <T variant="heading" color={colors.onPanel}>{number(value, 1)} g</T>
              <T variant="small" color={colors.onPanelMuted}>{label}</T>
            </View>
          ))}
        </View>
      </Card>
      <View style={styles.amount}>
        <View style={{ flex: 1 }}>
          <Field label="Amount" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" selectTextOnFocus maxLength={7} />
        </View>
        <IconButton name="remove" label="Less" onPress={() => nudge(-1)} />
        <IconButton name="add" label="More" onPress={() => nudge(1)} />
      </View>
      <View style={{ gap: space.sm }}>
        {options.map((p) => {
          const on = p.label === portion.label;
          return (
            <Touch key={p.label} accessibilityRole="button" accessibilityState={{ selected: on }}
              onPress={() => {
                if (on) return;
                // Switching between grams and a named portion keeps a sensible starting amount.
                setAmount(p.label === 'g' ? String(Math.round(grams) || 100) : '1');
                setPortion(p);
              }}
              style={[styles.option, on && { backgroundColor: colors.ink }]}>
              <T variant="label" color={on ? colors.onInk : colors.ink} style={{ flex: 1 }}>{p.label === 'g' ? 'Grams' : p.label}</T>
              {p.label !== 'g' && <T variant="small" color={on ? colors.onInkMuted : colors.muted}>{number(p.grams, 1)} g</T>}
            </Touch>
          );
        })}
      </View>
      {!valid && amount !== '' && <T color={colors.error}>Enter an amount above zero, up to 5 kg.</T>}
      <Button title={entry ? 'Save' : 'Add food'} disabled={!valid}
        onPress={() => {
          success();
          leave(() => saveEntry(day, { id: entry?.id, meal: entry?.meal ?? meal, food, portion, count }));
        }} />
    </Screen>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  amount: { flexDirection: 'row', alignItems: 'flex-end', gap: space.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 50, paddingHorizontal: space.lg, borderRadius: radius.md, backgroundColor: colors.sunken },
}));
