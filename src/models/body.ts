import { muscleNames, type Muscle } from '../lib/training.ts';
import { finishes, STRIDE, type Model } from './mesh.ts';

/** Part 0 is skin. The muscles follow in this order, and last come a few that no exercise here counts, such as the shins. */
export const bodyParts = Object.keys(muscleNames) as Muscle[];
export const OTHER = bodyParts.length + 1;
/** Muscles seen from behind. Everything else is on the front. */
export const behind = new Set<Muscle>(['upper-back', 'lower-back', 'trapezius', 'triceps', 'gluteal', 'hamstring', 'calves']);

/** Half a body, as written by scripts/build-body.py. */
export type HalfBody = { corners: number; triangles: number; parts: string[]; shorts: string; bytes: string };

const HEIGHT = 180;
const SCALE = 2.62 / HEIGHT;

function unpack(text: string) {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** Puts the two halves together. It stands facing +z. */
export function assemble({ corners: count, triangles, parts, shorts, bytes }: HalfBody): Model {
  const numbers = new Int16Array(unpack(shorts).buffer);
  const small = unpack(bytes);
  const signed = new Int8Array(small.buffer);
  const partOf = parts.map((name) => (name === 'skin' ? 0 : name === 'other' ? OTHER : bodyParts.indexOf(name as Muscle) + 1));
  const corners = new Float32Array(count * 2 * STRIDE);
  for (let i = 0; i < count; i++) {
    const part = partOf[small[count * 3 + i]];
    for (const side of [1, -1]) {
      corners.set([
        (numbers[i] / 100) * SCALE * side, (numbers[count + i] / 100 - HEIGHT / 2) * SCALE, (numbers[count * 2 + i] / 100) * SCALE, part,
        (signed[i] / 127) * side, signed[count + i] / 127, signed[count * 2 + i] / 127, small[count * 4 + i] / 255,
        small[count * 5 + i] / 50, small[count * 6 + i] / 10, part ? finishes.muscle : finishes.skin, 0,
      ], (side > 0 ? i : count + i) * STRIDE);
    }
  }
  const faces = new Uint16Array(triangles * 6);
  for (let i = 0; i < triangles * 3; i++) {
    const corner = numbers[count * 3 + i];
    faces[i] = corner;
    faces[triangles * 3 + i] = corner + count;
  }
  return { key: 'body', corners, faces };
}

let made: Promise<Model> | undefined;
/** Loaded when it's first needed, because it's large. */
export const loadBody = () => (made ??= import('../data/body.json').then(({ default: half }) => assemble(half)));

/** The view that shows one muscle up close, on both sides of the body. */
export function closeUp({ corners }: Model, muscle: Muscle) {
  const part = bodyParts.indexOf(muscle) + 1;
  let [low, high, wide] = [9, -9, 0];
  for (let i = 0; i < corners.length; i += STRIDE) {
    if (corners[i + 3] !== part) continue;
    low = Math.min(low, corners[i + 1]);
    high = Math.max(high, corners[i + 1]);
    wide = Math.max(wide, corners[i]);
  }
  return { y: (low + high) / 2, zoom: Math.min(1.8, 1.15 / Math.max(wide, (high - low) / 2)) };
}
