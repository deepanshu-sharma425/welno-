import { speedOf } from './calories';
import { nextStep } from './progression';
import { useStore, type Profile } from './store';
import type { ExerciseLog, Part, SetEntry } from './training';

const LB = 2.20462;
const MILE = 1.609344;
export const number = (n: number, digits = 0) => n.toLocaleString('en', { maximumFractionDigits: digits });

export const useWeight = () => weightIn(useStore((s) => s.profile.units));
export type Weight = ReturnType<typeof weightIn>;
export function weightIn(units: Profile['units']) {
  const metric = units === 'Metric';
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
    distance: (km: number) => (metric ? `${number(km, 2)} km` : `${number(km / MILE, 2)} miles`),
    speed: (kmh: number) => (metric ? `${number(kmh, 1)} km/h` : `${number(kmh / MILE, 1)} mph`),
    /** One press of a speed stepper, half a km/h or mph, in km/h. 0 gives the nearest step. */
    speedStep: (kmh: number, dir: 1 | -1 | 0) => ((Math.round((kmh * 2) / (metric ? 1 : MILE)) + dir) / 2) * (metric ? 1 : MILE),
  };
}

export const duration = (s: number) =>
  s < 60 ? `${s} sec` : s % 60 ? `${Math.floor(s / 60)} min ${s % 60} sec` : `${s / 60} min`;
export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};
export const describePart = (p: Part, w: Weight) => {
  if (!p.seconds) return p.kg ? `${p.reps} × ${w.show(p.kg)}` : `${p.reps} reps`;
  const kmh = speedOf(p);
  return `${duration(p.seconds)}${kmh ? ` at ${w.speed(kmh)}` : ''}${p.incline ? `, ${number(p.incline, 1)}% incline` : ''}`;
};
export const describeSet = (s: SetEntry, weight: Weight) => s.parts.map((p) => describePart(p, weight)).join(', then ');
/** What to change next time. Null when the target wasn't reached, so the same numbers are worth repeating. */
export function describeNext(e: ExerciseLog, w: Weight): string | null {
  const step = nextStep(e);
  if (!step) return null;
  if (step.kind === 'weight') return `Go up to ${w.show(w.step(Math.max(...e.sets.map((s) => s.parts[0].kg)), 1))}`;
  return step.kind === 'reps' ? `Add ${step.by} rep a set` : `Hold ${step.by} seconds longer`;
}
export const shortDate = (at: number) => new Date(at).toLocaleDateString('en', { weekday: 'short', month: 'short', day: 'numeric' });
export const hours = (h: number) => (h < 1 ? 'under 1 h' : `${Math.round(h)} h`);
/** "150 g", or "2 × cup (316 g)" for named portions. */
export const describePortion = (p: { label: string; grams: number }, count: number) =>
  p.label === 'g' ? `${number(count, 1)} g` : `${number(count, 2)} × ${p.label} (${number(p.grams * count)} g)`;
