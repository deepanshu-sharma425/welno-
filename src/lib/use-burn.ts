import { useMemo } from 'react';
import { intakeByDay, measureBurn } from './burn';
import { restingKcal } from './calories';
import { usualBurn } from './nutrition';
import { useStore } from './store';

/** What this person burns, from their own logs. `kcal` is null until it can be trusted, and `usual` is what the formula says. */
export function useBurn(now: number) {
  const food = useStore((s) => s.food);
  const profile = useStore((s) => s.profile);
  const intake = useMemo(() => intakeByDay(food), [food]);
  return useMemo(() => {
    const resting = restingKcal(profile);
    const result = measureBurn(intake, profile.weights, resting, now);
    return {
      intake, resting, usual: usualBurn(resting, profile.gymDays), result,
      kcal: 'burn' in result && !result.burn.odd ? Math.round(result.burn.kcal / 10) * 10 : null,
    };
  }, [intake, profile, now]);
}
