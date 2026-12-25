import { useMemo } from 'react';
import type { Heat, Muscle } from '@/lib/training';
import { behind, body, bodyParts } from '@/models/body';
import { useTheme } from '@/theme';
import { PointModel, type Paint } from './PointModel';

/** Colours each muscle from 0 (rested) to 1, and dims the others while one is picked. */
export const bodyPaint = (heat: Heat, color: (value: number) => string, picked?: Muscle | null): Paint => [
  { color: '#8C8C8C', glow: 0.5 },
  ...bodyParts.map((m) => {
    const value = heat[m] ?? 0;
    return { color: color(value), glow: (0.85 + 0.5 * Math.min(value * 2, 1)) * (!picked ? 1 : picked === m ? 1.5 : 0.45) };
  }),
];
/** The angle that shows a muscle best, or null to keep turning. */
export const facing = (picked: Muscle | null) => (picked ? (behind.has(picked) ? Math.PI : 0) : null);

/** The 3D body. Picking a muscle turns it into view. */
export function BodyModel({ heat, size, picked, label, onFail }: { heat: Heat; size: number; picked: Muscle | null; label: string; onFail: () => void }) {
  const { colors, panelHeat } = useTheme();
  const paint = useMemo(() => bodyPaint(heat, panelHeat, picked), [heat, panelHeat, picked]);
  return (
    <PointModel model={body()} paint={paint} size={size} back={colors.panel} accent={colors.accent} label={label} draggable tilt={0.08} facing={facing(picked)} onFail={onFail} />
  );
}
