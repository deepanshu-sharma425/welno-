import { circle, dotted, hexagon, Shape, type Model } from './mesh.ts';

/** Part 0 is steel, 1 the heads, 2 the letter on them and 3 the ring around it. */
export const dumbbellPaint = (accent: string) => [{ color: '#E6E8EA' }, { color: '#4A4D53' }, { color: accent }, { color: '#FFFFFF' }];

/** A hex dumbbell with its bar along x and the app's icon on both ends. */
function build(): Model {
  const shape = new Shape();
  const round = circle(36);

  // The handle: thicker in the middle, with a grip.
  shape.turn([[-0.46, 0.108], [-0.4, 0.108]], round);
  shape.finish = 'grip';
  shape.turn(Array.from({ length: 13 }, (_, i): [number, number, number] => {
    const x = (i / 12 - 0.5) * 0.8;
    return [x, 0.112 + 0.016 * Math.cos((x / 0.4) * (Math.PI / 2)), 0.05];
  }), round);
  shape.finish = 'metal';
  shape.turn([[0.4, 0.108], [0.46, 0.108]], round);

  for (const mirror of [false, true]) {
    shape.mirror = mirror;
    shape.part = 0;
    shape.turn([[0.4, 0.114, 0, 0.6], [0.42, 0.15, 0.008], [0.46, 0.165, 0.01], [0.5, 0.17, 0.006, 0.5], [0.53, 0.17, 0, 0.3]], round);
    shape.part = 1;
    shape.finish = 'rubber';
    shape.turn([[0.5, 0, 0, 0.3], [0.5, 0.24, 0.02, 0.5], [0.515, 0.27, 0.02], [0.515, 0.44, 0.03], [0.6, 0.555, 0.05], [1.09, 0.555, 0.05], [1.18, 0.46, 0.03], [1.18, 0.405, 0.012], [1.165, 0.39, 0.01, 0.7], [1.165, 0]], hexagon());
    shape.finish = 'metal';
    shape.part = 0;
    shape.turn([[1.16, 0.362, 0, 0.6], [1.186, 0.356, 0.006], [1.186, 0.33, 0.006], [1.16, 0.324, 0, 0.6]], round);
    shape.finish = 'paint';
    shape.part = 2;
    // Seen from outside, right and left swap on the far end.
    for (const [x, y] of dotted('W')) shape.dot(1.165, y * 0.073 + 0.01, x * (mirror ? 0.073 : -0.073), 1, 0, 0, 0.031, 0.011);
    shape.part = 3;
    for (let i = 0; i < 26; i++) {
      const a = ((i + 0.5) / 26) * Math.PI * 2;
      shape.dot(1.165, Math.sin(a) * 0.29, Math.cos(a) * 0.29, 1, 0, 0, 0.0125, 0.006);
    }
    shape.finish = 'metal';
  }
  return shape.done('dumbbell', true);
}

let made: Model | undefined;
export const dumbbell = () => (made ??= build());
