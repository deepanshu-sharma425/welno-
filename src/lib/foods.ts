import { useEffect, useMemo, useState } from 'react';
import { indianFoods } from '@/data/indian-foods';
import { buildIndex, toFood, type FoodRow, type Index } from './nutrition';
import { useStore } from './store';

let library: Index | null = null;
let loading: Promise<Index> | undefined;

/** A few hundred foods at a time, so the screen this opens with stays smooth. */
const BATCH = 500;
async function build(): Promise<Index> {
  const rows = (await import('@/data/foods.json')).default as FoodRow[];
  const index = buildIndex(indianFoods.map(toFood), true);
  for (let i = 0; i < rows.length; i += BATCH) {
    await new Promise((done) => setTimeout(done));
    index.push(...buildIndex(rows.slice(i, i + BATCH).map(toFood)));
  }
  return (library = index);
}

/** The USDA list, Indian foods and the user's own. Loaded when first needed, so it never slows app start. Null until ready. */
export function useFoodIndex(): Index | null {
  const custom = useStore((s) => s.customFoods);
  const [base, setBase] = useState(library);
  useEffect(() => {
    if (library) return;
    let current = true;
    // If it fails, such as offline on the web, the next screen that needs it tries again.
    void (loading ??= build().finally(() => (loading = undefined))).then((index) => current && setBase(index));
    return () => {
      current = false;
    };
  }, []);
  return useMemo(() => base && [...buildIndex(custom), ...base], [base, custom]);
}
