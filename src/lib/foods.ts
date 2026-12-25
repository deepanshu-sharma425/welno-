import { useEffect, useMemo, useState } from 'react';
import { indianFoods } from '@/data/indian-foods';
import { buildIndex, toFood, type FoodRow, type Index } from './nutrition';
import { useStore } from './store';

let library: Index | null = null;

/** The USDA list, Indian foods and the user's own. Loaded when first needed, so it never slows app start. Null until ready. */
export function useFoodIndex(): Index | null {
  const custom = useStore((s) => s.customFoods);
  const [base, setBase] = useState(library);
  useEffect(() => {
    if (library) return;
    let current = true;
    void import('@/data/foods.json').then(({ default: rows }) => {
      library ??= [...buildIndex(indianFoods.map(toFood), true), ...buildIndex((rows as FoodRow[]).map(toFood))];
      if (current) setBase(library);
    });
    return () => {
      current = false;
    };
  }, []);
  return useMemo(() => base && [...buildIndex(custom), ...base], [base, custom]);
}
