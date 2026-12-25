import { sync } from '@/lib/api';
import { saveProfile, useStore, type Profile } from '@/lib/store';
import { Card } from './ui';
import { Ruler } from './Ruler';

const LB = 2.20462;
const CM = 2.54;
const feet = (inches: number) => `${Math.floor(inches / 12)}′${inches % 12}″`;

/**
 * Each unit system gets its own scale. Nothing is reported until the dial is moved, so switching units never rounds a value.
 * `from` is the lightest weight offered, in kg.
 */
export function WeightRuler({ label, kg, from = 30, live, onChange }: { label: string; kg: number; from?: number; live?: boolean; onChange: (kg: number) => void }) {
  const metric = useStore((s) => s.profile.units) === 'Metric';
  // Half-kilo or one-pound marks.
  if (metric) {
    const low = Math.ceil(from);
    const count = (250 - low) * 2 + 1;
    return (
      <Ruler live={live} key={`kg${low}`} label={label} count={count} every={10} value={clamp((kg - low) * 2, count - 1)}
        format={(i) => `${low + i / 2} kg`} mark={(i) => String(low + i / 2)} onChange={(i) => onChange(low + i / 2)} />
    );
  }
  const low = from <= 30 ? 70 : Math.ceil(from * LB);
  const count = 551 - low;
  return (
    <Ruler live={live} key={`lb${low}`} label={label} count={count} every={10} value={clamp(kg * LB - low, count - 1)}
      format={(i) => `${low + i} lb`} mark={(i) => String(low + i)} onChange={(i) => onChange((low + i) / LB)} />
  );
}

export function WeightDial() {
  const kg = useStore((s) => s.profile.kg);
  return <Card><WeightRuler label="Weight" kg={kg} onChange={(v) => update({ kg: v })} /></Card>;
}

export function HeightDial() {
  const cm = useStore((s) => s.profile.cm);
  const metric = useStore((s) => s.profile.units) === 'Metric';
  return (
    <Card>
      {metric ? (
        <Ruler key="cm" label="Height" count={131} every={10} value={clamp(cm - 100, 130)}
          format={(i) => `${100 + i} cm`} mark={(i) => String(100 + i)} onChange={(i) => update({ cm: 100 + i })} />
      ) : (
        <Ruler key="in" label="Height" count={55} every={12} value={clamp(cm / CM - 36, 54)}
          format={(i) => feet(36 + i)} mark={(i) => `${(36 + i) / 12}′`} onChange={(i) => update({ cm: (36 + i) * CM })} />
      )}
    </Card>
  );
}

const clamp = (n: number, max: number) => Math.min(Math.max(Math.round(n), 0), max);

function update(patch: Partial<Pick<Profile, 'kg' | 'cm'>>) {
  saveProfile(patch);
  void sync();
}
