/** Parts a model can have, each with its own colour. */
export const PARTS = 18;

// The graphics chip does all the work. JavaScript only sends angles, times and colours.
const camera = `
precision highp float;
uniform vec2 spin, lean;
/** Height it looks at, and how close it is. */
uniform vec2 focus;
uniform vec4 paint[${PARTS}];
vec3 turned(vec3 p) {
  p = vec3(p.x * cos(spin.x) + p.z * sin(spin.x), p.y, p.z * cos(spin.x) - p.x * sin(spin.x));
  p = vec3(p.x, p.y * cos(spin.y) - p.z * sin(spin.y), p.y * sin(spin.y) + p.z * cos(spin.y));
  return vec3(p.x * lean.x - p.y * lean.y, p.x * lean.y + p.y * lean.x, p.z);
}
vec4 seen(vec3 p) {
  float depth = 3.6 - p.z;
  return vec4(p.x * 2.4 * focus.y, (p.y - focus.x) * 2.4 * focus.y, (7.0 * depth - 18.0) / 3.0, depth);
}`;

/** The surface itself. */
export const solid = {
  vertex: `${camera}
attribute vec4 place, face, look;
varying vec3 at, normal, grain, spot;
varying vec4 own, kind;
varying float open;
void main() {
  spot = place.xyz;
  at = turned(spot);
  normal = turned(face.xyz);
  grain = turned(vec3(1.0, 0.0, 0.0));
  own = paint[int(place.w + 0.5)];
  kind = look;
  open = face.w;
  gl_Position = seen(at);
}`,
  fragment: `
precision highp float;
uniform vec3 back, accent;
/** How much of the surface has appeared, and how many pixels there are to a unit. */
uniform float reveal, fine;
uniform vec2 focus, half_size;
varying vec3 at, normal, grain, spot;
varying vec4 own, kind;
varying float open;
const vec3 LAMP = vec3(-0.46, 0.66, 0.59);
float band(float x, float from, float to, float soft) {
  return smoothstep(from - soft, from + soft, x) - smoothstep(to - soft, to + soft, x);
}
// What a mirror would show: a dark studio with a wide lamp overhead, a tall one on each side and a pale floor.
float studio(vec3 r) {
  float top = band(r.y, 0.34, 0.9, 0.1) * band(r.x, -0.8, 0.62, 0.16);
  float left = band(r.x, -0.95, -0.62, 0.07) * band(r.y, -0.6, 0.42, 0.18);
  float right = band(r.x, 0.66, 0.84, 0.05) * band(r.y, -0.7, 0.4, 0.18);
  return 0.13 + 0.14 * r.y + top + left * 0.8 + right * 0.55 + smoothstep(0.0, -0.75, r.y) * 0.32;
}
void main() {
  float cell = fract(sin(dot(floor(spot * 60.0), vec3(12.9, 78.2, 37.7))) * 43758.5453);
  if (cell > reveal) discard;
  vec3 n = normalize(normal);
  vec3 v = normalize(vec3(-at.xy, 3.6 - at.z));
  float finish = kind.z;
  bool muscle = finish > 0.5 && finish < 1.5;
  bool metal = finish > 1.5 && finish < 3.5;
  if (finish > 2.5 && finish < 3.5) {
    // A diamond grip, cut into the surface.
    float turn = 6.2832 / 0.026;
    vec2 cut = sin(vec2(kind.y + kind.w, kind.y - kind.w) * turn) * smoothstep(3.0, 7.0, 0.026 * fine);
    n = normalize(n + ((cut.x - cut.y) * normalize(grain) + (cut.x + cut.y) * normalize(cross(grain, n))) * 0.3);
  }
  float facing = clamp(dot(n, v), 0.0, 1.0);
  float key = max(dot(n, LAMP), 0.0);
  float fill = max(dot(n, vec3(0.86, 0.1, 0.5)), 0.0);
  float sky = 0.5 + 0.5 * n.y;
  float shade = open * open;
  float gleam = max(dot(n, normalize(LAMP + v)), 0.0);
  float rim = pow(1.0 - facing, 3.5) * (0.35 + 0.65 * smoothstep(-0.4, 0.8, n.y)) * shade;
  vec3 color = own.rgb * own.a;
  if (metal) {
    float mirrored = studio(reflect(-v, n)) * (0.35 + 0.65 * shade);
    color = color * (mirrored * 0.95 + 0.06 + 0.12 * key) + vec3(max(mirrored - 0.75, 0.0)) * 0.55 + vec3(rim) * 0.12;
  } else if (finish > 4.5) {
    color *= 0.72 + 0.4 * key;
  } else if (finish > 3.5) {
    float mirrored = studio(reflect(-v, n));
    color = color * (0.24 + 0.24 * sky * shade + 0.62 * key * mix(0.4, 1.0, shade) + 0.3 * fill) + vec3(pow(gleam, 18.0) * 0.16 + mirrored * 0.05 * shade + rim * 0.2);
  } else {
    float light = 0.12 + 0.22 * sky * shade + (0.82 * key + 0.18 * fill) * mix(0.35, 1.0, shade);
    float line = 1.0;
    if (muscle) {
      // Muscles have a dark line where two meet, soft shade beside it, and fibres.
      line = smoothstep(0.02, 0.24, kind.x);
      float fibre = sin(kind.y * 6.2832) * smoothstep(0.15, 0.9, kind.x) * smoothstep(2.5, 4.5, 0.0124 * fine);
      light *= mix(0.3, 1.0, line) * mix(0.72, 1.0, smoothstep(0.0, 1.5, kind.x)) * (1.0 + 0.075 * fibre);
    } else line = smoothstep(0.02, 0.2, kind.x) * 0.6 + 0.4;
    color = color * light * line + vec3(pow(gleam, 26.0) * 0.14 * line * shade) + mix(own.rgb, vec3(1.0), 0.6) * rim * 0.34;
  }
  // It glows where it is still appearing.
  color = mix(color, accent, smoothstep(reveal - 0.12, reveal, cell) * step(reveal, 0.999));
  // Up close it runs out of the picture, so its edges fade away.
  vec2 off = abs(gl_FragCoord.xy / half_size - 1.0);
  color = mix(color, back, smoothstep(0.8, 1.0, max(off.x, off.y)) * smoothstep(1.02, 1.2, focus.y));
  gl_FragColor = vec4(color, 1.0);
}`,
};

/** Specks that gather into a model or flow from one to the next, and a few loose ones that never settle. */
export const dust = {
  vertex: `${camera}
attribute vec4 place, face;
attribute vec3 old;
uniform float time, formed, size, morph;
uniform vec3 accent;
varying vec4 color;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float id = dot(place, vec4(12.9, 78.2, 37.7, 91.3));
  vec3 away = vec3(hash(id), hash(id + 1.0), hash(id + 2.0)) * 2.0 - 1.0;
  float loose = step(1.5, face.w);
  float arrive = clamp(formed * 2.0 - hash(id + 3.0) * 0.6, 0.0, 1.0);
  arrive = 1.0 - pow(1.0 - arrive, 3.0);
  // They come from the model before, bulging out on the way, or from dust the first time.
  vec3 from = mix(away * 2.4, old + away * 0.5 * sin(arrive * 3.1416), morph);
  vec3 p = mix(from, place.xyz, max(arrive, loose)) + away * mix(0.003, 0.02, loose) * sin(time * 1.6 + id);
  p = turned(p);
  vec3 out_ = turned(face.xyz);
  float near = clamp((p.z + 1.3) / 2.6, 0.0, 1.0);
  gl_Position = seen(p + vec3(0.0, 0.0, 0.01));
  if (loose < 0.5 && out_.z < 0.02 && arrive > 0.7) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vec4 own = paint[int(place.w + 0.5)];
  float light = 0.35 + 0.75 * max(dot(out_, vec3(-0.46, 0.66, 0.59)), 0.0);
  color = mix(vec4(own.rgb * own.a * light, 1.0 - smoothstep(0.88, 1.0, formed)), vec4(mix(vec3(1.0), accent, step(0.8, hash(id + 5.0))), 0.2 + 0.12 * sin(time * 2.0 + id * 3.0)), loose);
  gl_PointSize = size * (0.75 + 0.75 * near) * mix(1.35, 1.0, loose);
}`,
  fragment: `
precision mediump float;
varying vec4 color;
void main() {
  float edge = (1.0 - smoothstep(0.3, 0.5, length(gl_PointCoord - 0.5))) * color.a;
  if (edge < 0.03) discard;
  gl_FragColor = vec4(color.rgb, 1.0) * edge;
}`,
};
