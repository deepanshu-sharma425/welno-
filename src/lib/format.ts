import { useStore } from './store';
import type { Part, SetEntry } from './training';

const LB = 2.20462;
export const number = (n: number, digits = 0) => n.toLocaleString('en', { maximumFractionDigits: digits });

export function useWeight() {
  const metric = useStore((s) => s.profile.units) === 'Metric';
  const unit = metric ? 'kg' : 'lb';
  return {
    unit,
    show: (kg: number) => `${metric ? number(kg, 1) : number(kg * LB)} ${unit}`,
    /** For small differences, where a whole pound is too coarse. */
    fine: (kg: number) => `${number(metric ? kg : kg * LB, 1)} ${unit}`,
    /** Turns an amount per kg into one per kg or lb, to two figures. */
    per: (perKg: number) => Number((metric ? perKg : perKg / LB).toPrecision(2)),
    /** One press of a weight stepper, in kg. */
    step: (kg: number, dir: 1 | -1) => (metric ? Math.max(0, kg + dir * 2.5) : Math.max(0, (Math.round((kg * LB) / 5) + dir) * 5) / LB),
  };
}

export const duration = (s: number) =>
  s < 60 ? `${s} sec` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s / 60} min`;
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const describePart = (p: Part, weight: (kg: number) => string) =>
  (p.seconds ? duration(p.seconds) : p.kg ? `${p.reps} × ${weight(p.kg)}` : `${p.reps} reps`);
export const describeSet = (s: SetEntry, weight: (kg: number) => string) => s.parts.map((p) => describePart(p, weight)).join(', then ');
export const shortDate = (at: number) => new Date(at).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
export const hours = (h: number) => (h < 1 ? 'under 1 h' : `${Math.round(h)} h`);
/** "150 g", or "2 × cup (316 g)" for named portions. */
export const describePortion = (p: { label: string; grams: number }, count: number) =>
  p.label === 'g' ? `${number(count, 1)} g` : `${number(count, 2)} × ${p.label} (${number(p.grams * count)} g)`;
