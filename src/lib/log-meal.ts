import { useCallback, useState } from 'react';
import { sync } from './api';
import { number } from './format';
import { success } from './haptics';
import type { MealItem } from './meals';
import { calorieState, total, type Meal } from './nutrition';
import { get, logMeal, removeEntries } from './store';

export type Notice = { id: number; text: string; detail?: string; /** The day is over its calories. */ over?: boolean; undo?: () => void };

/** What's left of a day's calories and protein, in words. */
export function leftFor(day: string) {
  const { foodGoals, food } = get();
  const eaten = total(food[day] ?? []);
  const { left, over } = calorieState(eaten.kcal, foodGoals.kcal);
  const protein = Math.round(foodGoals.protein - eaten.protein);
  if (over) return { over: true, detail: `${number(over)} kcal over your goal of ${number(foodGoals.kcal)}` };
  return { over: false, detail: protein > 0 ? `${number(left)} kcal and ${protein} g protein left` : `${number(left)} kcal left, protein goal reached` };
}

/** Logs a meal in one go and keeps a message with an undo for it. */
export function useMealLog(day: string, meal: Meal) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const clear = useCallback(() => setNotice(null), []);
  const log = (what: { id?: string; items: MealItem[] }) => {
    success();
    const ids = logMeal(day, meal, what);
    setNotice({
      id: Date.now(), text: `Added to ${meal.toLowerCase()}`, ...leftFor(day),
      undo: () => {
        removeEntries(day, ids);
        setNotice(null);
        void sync();
      },
    });
    void sync();
  };
  return { notice, setNotice, clear, log };
}
