import { useEffect, useMemo, useState } from 'react';
import type { Heat, Muscle } from '@/lib/training';
import { behind, bodyParts, closeUp, loadBody } from '@/models/body';
import type { Model } from '@/models/mesh';
import { useTheme } from '@/theme';
import { Model3D, type Paint } from './Model3D';

/** Colours each muscle from 0 (rested) to 1, and dims the others while one is picked. */
export const bodyPaint = (heat: Heat, color: (value: number) => string, picked?: Muscle | null): Paint => {
  const others = picked ? 0.5 : 1;
  return [
    { color: '#8C8C8C', glow: 0.85 * others },
    ...bodyParts.map((m) => {
      const value = heat[m] ?? 0;
      return { color: color(value), glow: (1.3 - 0.25 * Math.min(value * 2, 1)) * (picked === m ? 1.15 : others) };
    }),
    { color: color(0), glow: 1.15 * others },
  ];
};
/** The angle that shows a muscle best, or null to keep turning. */
export const facing = (picked: Muscle | null) => (picked ? (behind.has(picked) ? Math.PI : 0) : null);

/** The 3D body once it has loaded, and where to look for the picked muscle. */
export function useBody(picked: Muscle | null, onFail: () => void) {
  const [model, setModel] = useState<Model | null>(null);
  useEffect(() => {
    let current = true;
    loadBody().then((m) => current && setModel(m), () => current && onFail());
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const focus = useMemo(() => (model && picked ? closeUp(model, picked) : undefined), [model, picked]);
  return { model, focus, facing: facing(picked) };
}

/** The 3D body. Picking a muscle turns it into view. */
export function BodyModel({ heat, size, picked, label, onFail }: { heat: Heat; size: number; picked: Muscle | null; label: string; onFail: () => void }) {
  const { colors, panelHeat } = useTheme();
  const paint = useMemo(() => bodyPaint(heat, panelHeat, picked), [heat, panelHeat, picked]);
  return <Model3D {...useBody(picked, onFail)} paint={paint} size={size} back={colors.panel} accent={colors.accent} label={label} draggable tilt={0.08} onFail={onFail} />;
}
