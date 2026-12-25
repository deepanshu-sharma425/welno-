/** Parts a model can have, each with its own colour. */
export const PARTS = 16;

// The graphics chip moves every point. JavaScript only sends angles, times and colours.
export const vertex = `
precision highp float;
attribute vec4 point;
attribute vec4 face;
attribute vec3 old;
uniform vec2 spin, lean;
uniform float time, formed, size, solid, morph, sparkle;
uniform vec3 accent;
uniform vec4 paint[${PARTS}];
varying float glow;
varying vec3 color;
float hash(float n) { return fract(sin(n) * 43758.5453); }
vec3 turned(vec3 p, float a) {
  p = vec3(p.x * cos(a) + p.z * sin(a), p.y, p.z * cos(a) - p.x * sin(a));
  p = vec3(p.x, p.y * cos(spin.y) - p.z * sin(spin.y), p.y * sin(spin.y) + p.z * cos(spin.y));
  return vec3(p.x * lean.x - p.y * lean.y, p.x * lean.y + p.y * lean.x, p.z);
}
void main() {
  float id = dot(point, vec4(12.9, 78.2, 37.7, 91.3));
  vec3 away = vec3(hash(id), hash(id + 1.0), hash(id + 2.0)) * 2.0 - 1.0;
  float dust = step(1.5, point.w);
  float arrive = clamp(formed * 1.6 - hash(id + 3.0) * 0.6, 0.0, 1.0);
  arrive = 1.0 - pow(1.0 - arrive, 3.0);
  // Points come from the model before, bulging out on the way, or from dust the first time.
  vec3 from = mix(away * 2.4, old + away * 0.5 * sin(arrive * 3.1416), morph);
  vec3 p = mix(from, point.xyz, max(arrive, dust));
  p += away * mix(0.008, 0.003, solid) * sin(time * 1.6 + id);
  float a = spin.x * mix(1.0, 0.25, dust);
  p = turned(p, a);
  float depth = 3.6 - p.z;
  float near = clamp((p.z + 1.3) / 2.6, 0.0, 1.0);
  float facing = turned(face.xyz, a).z;
  float surface = step(0.5, length(face.xyz)) * solid * (1.0 - dust);
  float hidden = surface * step(facing, 0.02) * step(0.7, arrive);
  gl_Position = hidden > 0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : vec4(p.xy * 2.4 / depth, -p.z / 3.0, 1.0);
  vec4 own = paint[int(face.w + 0.5)];
  float twinkle = 0.8 + 0.2 * sin(time * 2.0 + id * 3.0);
  float light = mix(0.3 + 0.8 * near, 0.4 + 0.8 * max(facing, 0.0), surface);
  glow = mix(point.w * light * own.a, 0.22, dust) * twinkle;
  color = mix(mix(own.rgb, vec3(1.0), dust), accent, step(0.93, hash(id + 5.0)) * max(sparkle, dust));
  gl_PointSize = size * (0.75 + 0.75 * near) * mix(1.0, 1.35, surface);
}`;

export const fragment = `
precision mediump float;
uniform vec3 back;
varying float glow;
varying vec3 color;
void main() {
  float edge = 1.0 - smoothstep(0.3, 0.5, length(gl_PointCoord - 0.5));
  if (edge < 0.05) discard;
  gl_FragColor = vec4(mix(back, color, min(glow * 1.5, 1.0)), 1.0) * edge;
}`;
