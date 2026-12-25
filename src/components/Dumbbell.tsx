import { useMemo } from 'react';
import { dumbbell, dumbbellPaint } from '@/models/dumbbell';
import { Model3D } from './Model3D';

/** A turning 3D dumbbell. `back` must be dark and match what is behind it. */
export function Dumbbell(props: { size: number; back: string; accent: string; draggable?: boolean; paused?: boolean }) {
  const paint = useMemo(() => dumbbellPaint(props.accent), [props.accent]);
  return <Model3D {...props} model={dumbbell()} paint={paint} label="A turning dumbbell" />;
}
