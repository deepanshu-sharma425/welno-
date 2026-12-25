import { Cloud, COUNT, lathe, repeatable, type Model } from './cloud.ts';

const LB = 2.20462;
type Plate = { /** In its own unit. */ weight: number; radius: number; thick: number; color: string };
type Rack = { bar: number; plates: Plate[] };
/** The colours competition plates come in, so a loaded bar reads at a glance. */
const [red, blue, yellow, green, white, grey] = ['#F0322B', '#4C93FF', '#F5C518', '#35C26B', '#F4F4F4', '#A8A8A8'];
export const racks: Record<'kg' | 'lb', Rack> = {
  kg: {
    bar: 20,
    plates: [
      { weight: 25, radius: 0.6, thick: 0.1, color: red }, { weight: 20, radius: 0.6, thick: 0.085, color: blue }, { weight: 15, radius: 0.55, thick: 0.075, color: yellow },
      { weight: 10, radius: 0.46, thick: 0.065, color: green }, { weight: 5, radius: 0.36, thick: 0.055, color: white },
      { weight: 2.5, radius: 0.28, thick: 0.045, color: red }, { weight: 1.25, radius: 0.22, thick: 0.035, color: grey },
    ],
  },
  lb: {
    bar: 45,
    plates: [
      { weight: 45, radius: 0.6, thick: 0.09, color: blue }, { weight: 35, radius: 0.55, thick: 0.08, color: yellow }, { weight: 25, radius: 0.48, thick: 0.07, color: green },
      { weight: 10, radius: 0.36, thick: 0.055, color: white }, { weight: 5, radius: 0.28, thick: 0.045, color: red }, { weight: 2.5, radius: 0.22, thick: 0.035, color: grey },
    ],
  },
};

export type Loading = { /** Weights on each side, heaviest first. */ side: number[]; /** What the bar comes to with them on. */ total: number };
/** The plates that get closest to a weight without going over it. */
export function loadBar(kg: number, unit: 'kg' | 'lb'): Loading {
  const { bar, plates } = racks[unit];
  // Weights are stored in kg, so 135 lb arrives as 134.99.
  let left = ((unit === 'kg' ? kg : kg * LB) - bar) / 2 + 0.02;
  const side: number[] = [];
  for (const { weight } of plates) {
    while (left >= weight) {
      side.push(weight);
      left -= weight;
    }
  }
  return { side, total: bar + side.reduce((a, b) => a + b, 0) * 2 };
}

const SLEEVE = 0.66;
const END = 1.42;
/** A bar along x with real plates on both ends. Part 0 is the bar, and part n is the rack's nth plate. */
export function barbell({ side }: Loading, unit: 'kg' | 'lb'): Model {
  const cloud = new Cloud();
  const random = repeatable();
  const { plates } = racks[unit];
  const stack: { x: number; plate: Plate; part: number }[] = [];
  let x = SLEEVE + 0.05;
  for (const weight of side) {
    const part = plates.findIndex((p) => p.weight === weight);
    const plate = plates[part];
    // Anything that wouldn't fit on the sleeve is left off the drawing.
    if (x + plate.thick > END) break;
    stack.push({ x, plate, part: part + 1 });
    x += plate.thick + 0.012;
  }
  const spin = (along: number, radius: number, bright: number, out: number, up: number, part: number) => {
    const angle = random() * Math.PI * 2;
    const end = random() < 0.5 ? -1 : 1;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    cloud.add(along * end, radius * c, radius * s, bright, up * end, out * c, out * s, part);
  };

  const steel = lathe([[0, 0.035], [SLEEVE - 0.03, 0.035], [SLEEVE - 0.03, 0.085], [SLEEVE + 0.03, 0.085], [SLEEVE + 0.03, 0.055], [END, 0.055], [END, 0]], random);
  const bar = stack.length ? 1700 : COUNT;
  for (let i = 0; i < bar; i++) {
    const { along, radius, out, up } = steel.pick();
    spin(along, radius, 0.45 + random() * 0.5, out, up, 0);
  }
  const shapes = stack.map(({ x: from, plate: { radius: r, thick }, part }) => ({
    part, from, r, thick,
    shape: lathe([[from, 0.06], [from, r * 0.72], [from + thick * 0.2, r * 0.76], [from, r * 0.8], [from, r * 0.97], [from + thick * 0.15, r], [from + thick * 0.85, r],
      [from + thick, r * 0.97], [from + thick, r * 0.8], [from + thick * 0.8, r * 0.76], [from + thick, r * 0.72], [from + thick, 0.06]], random),
  }));
  const area = shapes.reduce((n, s) => n + s.shape.total, 0);
  const plated = COUNT - bar;
  shapes.forEach(({ part, from, r, thick, shape }, i) => {
    const share = i === shapes.length - 1 ? COUNT : Math.round((shape.total / area) * plated);
    for (let n = 0; n < share && !cloud.full; n++) {
      // Rims catch the light, which keeps neighbouring plates apart.
      if (random() < 0.3) spin(from + (random() < 0.5 ? 0.04 : 0.96) * thick, r * 0.985, 0.8 + random() * 0.2, 0.7, 0, part);
      else {
        const { along, radius, out, up } = shape.pick();
        spin(along, radius, 0.4 + random() ** 2 * 0.5, out, up, part);
      }
    }
  });
  return { key: `barbell ${unit} ${side.join('+')}`, points: cloud.points, lean: true, solid: true };
}
