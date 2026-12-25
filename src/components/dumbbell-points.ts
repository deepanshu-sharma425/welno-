/** Points on the surface of a dumbbell, 4 numbers each: x, y, z and brightness. The bar runs along x. */
export function dumbbellPoints(count: number): Float32Array {
  // Same cloud every time, so it never flickers between visits.
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  // Half of the outline as [distance along the bar, radius]; it is spun around the bar and mirrored.
  const outline: [number, number][] = [
    [0, 0.13], [0.36, 0.15], [0.5, 0.12], [0.52, 0.5], [0.56, 0.58], [0.68, 0.58], [0.72, 0.52], [0.74, 0.44],
    [0.76, 0.5], [0.8, 0.56], [0.92, 0.56], [0.96, 0.5], [0.98, 0.38], [1.0, 0.42], [1.04, 0.46], [1.14, 0.46], [1.19, 0.4], [1.2, 0.16], [1.18, 0],
  ];
  const areas = outline.slice(1).map(([x, r], i) => {
    const [x0, r0] = outline[i];
    return Math.hypot(x - x0, r - r0) * ((r + r0) / 2 + 0.03);
  });
  const area = areas.reduce((a, b) => a + b, 0);
  const rims = [[0.52, 0.55], [0.7, 0.57], [0.78, 0.54], [0.94, 0.54], [1.02, 0.45], [1.17, 0.43], [1.19, 0.2]];

  const points = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    let x: number, r: number, bright: number;
    if (random() < 0.24) {
      // Edges catch the light.
      [x, r] = rims[Math.floor(random() * rims.length)];
      bright = 0.65 + random() * 0.35;
    } else {
      let left = random() * area;
      let k = 0;
      while (k < areas.length - 1 && left > areas[k]) left -= areas[k++];
      const t = random();
      x = outline[k][0] + (outline[k + 1][0] - outline[k][0]) * t;
      r = outline[k][1] + (outline[k + 1][1] - outline[k][1]) * t;
      bright = 0.15 + random() ** 3 * 0.75;
    }
    const angle = random() * Math.PI * 2;
    const side = random() < 0.5 ? -1 : 1;
    points.set([x * side, r * Math.cos(angle), r * Math.sin(angle), bright], i * 4);
  }
  return points;
}
