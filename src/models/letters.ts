// Numbers and letters for the 3D models, as strokes in the style of the app's font: one thickness, square ends and round
// bowls. A capital is 1 high, with its middle at 0. Only what the plates and the trophy say is here.
type Point = readonly [x: number, y: number];

/** Half the thickness of a stroke. */
export const HALF = 0.085;
const TOP = 0.5 - HALF;

/** Part of an oval, with its sides a little straighter than a plain one, from one angle to another in degrees. */
const oval = (cx: number, cy: number, rx: number, ry: number, from: number, to: number): Point[] => {
  const steps = Math.ceil(Math.abs(to - from) / 12);
  const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.88;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + rx * soft(Math.cos(a)), cy + ry * soft(Math.sin(a))] as const;
  });
};
const line = (...points: Point[]) => points;

/** Each one's width and its strokes. Corners are made by strokes that overlap. */
const glyphs: Record<string, [width: number, strokes: Point[][]]> = {
  0: [0.64, [oval(0, 0, 0.235, TOP, 90, 450)]],
  1: [0.42, [line([0.08, 0.5], [0.08, -0.5]), line([0.08, 0.43], [-0.14, 0.28])]],
  2: [0.62, [[...oval(0, 0.19, 0.22, 0.225, 168, -38), [-0.17, -0.4]], line([-0.285, -TOP], [0.27, -TOP])]],
  3: [0.62, [oval(-0.01, 0.21, 0.2, 0.205, 155, -90), oval(-0.01, -0.205, 0.225, 0.21, 90, -155), line([-0.1, 0.005], [0.01, 0.005])]],
  4: [0.68, [line([0.11, 0.5], [0.11, -0.5]), line([-0.33, -0.2], [0.32, -0.2]), line([0.09, 0.43], [-0.24, -0.19])]],
  5: [0.62, [line([-0.22, TOP], [0.25, TOP]), line([-0.165, 0.45], [-0.19, -0.03]), oval(-0.005, -0.15, 0.225, 0.265, 142, -152)]],
  W: [1.04, [line([-0.43, 0.48], [-0.215, -0.47]), line([-0.215, -0.47], [0, 0.44]), line([0, 0.44], [0.215, -0.47]), line([0.215, -0.47], [0.43, 0.48])]],
  E: [0.56, [line([-0.19, 0.5], [-0.19, -0.5]), line([-0.2, TOP], [0.28, TOP]), line([-0.2, 0], [0.24, 0]), line([-0.2, -TOP], [0.28, -TOP])]],
  L: [0.54, [line([-0.18, 0.5], [-0.18, -0.5]), line([-0.2, -TOP], [0.27, -TOP])]],
  N: [0.68, [line([-0.25, 0.5], [-0.25, -0.5]), line([-0.25, 0.42], [0.25, -0.42]), line([0.25, 0.5], [0.25, -0.5])]],
  O: [0.84, [oval(0, 0, 0.335, TOP, 90, 450)]],
};
const GAP = 0.13;

/** The strokes of some text with its middle at 0, and how wide it all is. */
export function lettering(text: string): { width: number; strokes: Point[][] } {
  const width = [...text].reduce((n, c) => n + glyphs[c][0] + GAP, -GAP);
  let x = -width / 2;
  const strokes = [...text].flatMap((c) => {
    const [own, lines] = glyphs[c];
    const middle = x + own / 2;
    x += own + GAP;
    return lines.map((points) => points.map(([a, b]) => [a + middle, b] as const));
  });
  return { width, strokes };
}
