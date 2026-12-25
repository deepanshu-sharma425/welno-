import { useCallback, useState } from 'react';
import { sync } from './api';
import { number } from './format';
import { success } from './haptics';
import type { MealItem } from './meals';
import { total, type Meal } from './nutrition';
import { get, logMeal, removeEntries } from './store';

export type Notice = { id: number; text: string; detail?: string; undo?: () => void };

/** What's left of a day's calories and protein, in words. */
export function leftFor(day: string) {
  const { foodGoals, food } = get();
  const eaten = total(food[day] ?? []);
  const [kcal, protein] = [Math.round(foodGoals.kcal - eaten.kcal), Math.round(foodGoals.protein - eaten.protein)];
  const energy = kcal >= 0 ? `${number(kcal)} kcal` : `${number(-kcal)} kcal over`;
  return `${energy}${kcal >= 0 && protein <= 0 ? ' left, protein goal reached' : kcal >= 0 ? ` and ${protein} g protein left` : protein > 0 ? `, ${protein} g protein left` : ', protein goal reached'}`;
}

/** Logs a meal in one go and keeps a message with an undo for it. */
export function useMealLog(day: string, meal: Meal) {
  const [notice, setNotice] = useState<Notice | null>(null);
  const clear = useCallback(() => setNotice(null), []);
  const log = (what: { id?: string; items: MealItem[] }) => {
    success();
    const ids = logMeal(day, meal, what);
    setNotice({
      id: Date.now(), text: `Added to ${meal.toLowerCase()}`, detail: leftFor(day),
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
