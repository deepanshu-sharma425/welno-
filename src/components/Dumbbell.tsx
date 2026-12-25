import { dumbbell } from '@/models/dumbbell';
import { PointModel, type Paint } from './PointModel';

const white: Paint = [{ color: '#FFFFFF' }];

/** A turning 3D dumbbell. `back` must be dark and match what is behind it. */
export const Dumbbell = (props: { size: number; back: string; accent: string; draggable?: boolean; paused?: boolean }) => (
  <PointModel {...props} model={dumbbell()} paint={white} label="A turning dumbbell" />
);
