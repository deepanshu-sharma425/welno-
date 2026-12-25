import { useDeferredValue, useMemo, useState } from 'react';
import { View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { Field } from '@/components/Field';
import { MealRow } from '@/components/MealRow';
import { Toast } from '@/components/Toast';
import { Button, Card, IconButton, Screen, T } from '@/components/ui';
import { sync } from '@/lib/api';
import { useFoodIndex } from '@/lib/foods';
import { describePortion, number } from '@/lib/format';
import { remove } from '@/lib/haptics';
import { useMealLog } from '@/lib/log-meal';
import { itemKcal, mealTotal, nameMeal, readMeal } from '@/lib/meals';
import { mealAt, meals } from '@/lib/nutrition';
import { deleteMeal, saveMeal, useStore } from '@/lib/store';
import { dayKey } from '@/lib/training';
import { makeStyles, space, useTheme } from '@/theme';

/** Type a whole meal at once, then log it or keep it for next time. */
export default function MealsScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const params = useLocalSearchParams<{ day?: string; meal?: string }>();
  const [fallback] = useState(() => ({ day: dayKey(new Date()), meal: mealAt(new Date().getHours()) }));
  const day = params.day ?? fallback.day;
  const meal = meals.find((m) => m === params.meal) ?? fallback.meal;
  const index = useFoodIndex();
  const saved = useStore((s) => s.savedMeals);
  const { notice, setNotice, clear, log } = useMealLog(day, meal);
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const typed = useDeferredValue(text);
  const readings = useMemo(() => (index ? readMeal(typed, index) : []), [index, typed]);
  const items = readings.flatMap((r) => (r.item ? [r.item] : []));
  const sum = mealTotal(items);
  const clearText = () => {
    setText('');
    setName('');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen bottomInset>
        <View style={styles.header}>
          <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/food'))} />
          <T variant="title" style={{ flex: 1 }}>Meals</T>
        </View>
        <Field label={`Type your ${meal === 'Snacks' ? 'snack' : meal.toLowerCase()}`} value={text} onChangeText={setText} autoCorrect={false}
          placeholder="100 g soya chunks + 200 g dahi" placeholderTextColor={colors.muted} hint="Use +, commas or “and” between foods. Grams, katori, cups and pieces all work." />
        {readings.length > 0 && (
          <Card style={{ gap: space.md }}>
            {readings.map((r, i) => (
              <View key={i} style={styles.item}>
                <Ionicons name={r.item ? 'checkmark-circle' : 'help-circle'} size={22} color={r.item ? colors.ink : colors.error} />
                <View style={{ flex: 1 }}>
                  <T variant="label">{r.item?.food.name ?? `No match for “${r.text}”`}</T>
                  <T variant="small" color={colors.muted}>{r.item ? describePortion(r.item.portion, r.item.count) : 'Try a simpler name'}</T>
                </View>
                {r.item && <T variant="label">{number(Math.round(itemKcal(r.item)))} kcal</T>}
              </View>
            ))}
            {items.length > 0 && (
              <>
                <T variant="heading">{number(Math.round(sum.kcal))} kcal, {Math.round(sum.protein)} g protein</T>
                <Button title={`Add to ${meal.toLowerCase()}`} onPress={() => {
                  log({ items });
                  clearText();
                }} />
                <Field label="Name for next time" value={name} onChangeText={setName} placeholder={nameMeal(items)} placeholderTextColor={colors.muted}
                  maxLength={60} style={{ backgroundColor: colors.bg }} />
                <Button title="Save as a meal" icon="bookmark-outline" bg={colors.bg} onPress={() => {
                  const called = name.trim() || nameMeal(items);
                  saveMeal(called, items);
                  setNotice({ id: Date.now(), text: `Saved ${called}` });
                  clearText();
                  void sync();
                }} />
              </>
            )}
          </Card>
        )}
        <View style={{ gap: space.md }}>
          <T variant="heading">Saved meals</T>
          {saved.length > 0 ? (
            <Card style={{ paddingVertical: space.sm }}>
              {saved.map((m, i) => (
                <MealRow key={m.id} meal={m} divider={i > 0} onLog={() => log(m)} onDelete={() => {
                  remove();
                  deleteMeal(m.id);
                  void sync();
                }} />
              ))}
            </Card>
          ) : <T color={colors.muted}>Type a meal above and save it to log it in one tap next time.</T>}
          <T variant="small" color={colors.muted}>Indian dishes use typical values. Oil and ghee change them a lot, so adjust an item if you know yours.</T>
        </View>
      </Screen>
      {notice && <Toast key={notice.id} text={notice.text} detail={notice.detail} onUndo={notice.undo} onDone={clear} />}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  item: { flexDirection: 'row', alignItems: 'center', gap: space.md },
}));
