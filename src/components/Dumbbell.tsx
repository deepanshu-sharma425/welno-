import { useEffect, useRef, useState } from 'react';
import { AppState, PanResponder, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useIsFocused } from 'expo-router';
import { useReducedMotion } from '@/lib/hooks';
import { dumbbellPoints } from './dumbbell-points';

const POINTS = 7000;
const DUST = 140;
let cloud: Float32Array | undefined;

// The graphics chip moves every point. JavaScript only sends the angle and the time.
const vertex = `
precision highp float;
attribute vec4 point;
uniform vec2 spin;
uniform float time, formed, size;
varying float glow;
varying float tint;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float id = dot(point, vec4(12.9, 78.2, 37.7, 91.3));
  vec3 away = vec3(hash(id), hash(id + 1.0), hash(id + 2.0)) * 2.0 - 1.0;
  float dust = step(1.5, point.w);
  float arrive = clamp(formed * 1.6 - hash(id + 3.0) * 0.6, 0.0, 1.0);
  arrive = 1.0 - pow(1.0 - arrive, 3.0);
  vec3 p = mix(away * 2.4, point.xyz, max(arrive, dust));
  p += away * 0.008 * sin(time * 1.6 + id);
  float a = spin.x * mix(1.0, 0.25, dust);
  p = vec3(p.x * cos(a) + p.z * sin(a), p.y, p.z * cos(a) - p.x * sin(a));
  p = vec3(p.x, p.y * cos(spin.y) - p.z * sin(spin.y), p.y * sin(spin.y) + p.z * cos(spin.y));
  // A slight lean, so it never looks flat.
  p.xy = vec2(p.x * 0.88 - p.y * 0.47, p.x * 0.47 + p.y * 0.88);
  float depth = 3.6 - p.z;
  gl_Position = vec4(p.xy * 2.4 / depth, 0.0, 1.0);
  float near = clamp((p.z + 1.3) / 2.6, 0.0, 1.0);
  float twinkle = 0.8 + 0.2 * sin(time * 2.0 + id * 3.0);
  glow = mix(point.w * (0.3 + 0.8 * near), 0.22, dust) * twinkle;
  tint = step(0.93, hash(id + 5.0));
  gl_PointSize = size * (0.75 + 0.75 * near);
}`;
const fragment = `
precision mediump float;
uniform vec3 back, ink, accent;
varying float glow;
varying float tint;
void main() {
  float edge = 1.0 - smoothstep(0.3, 0.5, length(gl_PointCoord - 0.5));
  gl_FragColor = vec4(mix(back, mix(ink, accent, tint), min(glow * 1.5, 1.0)), 1.0) * edge;
}`;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

type Drawing = { colors: (back: string, accent: string) => void; draw: (time: number, formed: number, turn: number, tilt: number) => void };

function prepare(gl: ExpoWebGLRenderingContext): Drawing | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('Dumbbell shader failed', gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  if (!cloud) {
    cloud = new Float32Array((POINTS + DUST) * 4);
    cloud.set(dumbbellPoints(POINTS));
    // Loose specks around it, marked by a brightness above 1.5.
    for (let i = POINTS; i < POINTS + DUST; i++) {
      cloud.set([Math.sin(i * 12.9) * 1.7, Math.sin(i * 78.2) * 1.5, Math.sin(i * 37.7) * 1.2, 2], i * 4);
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, cloud, gl.STATIC_DRAW);
  const point = gl.getAttribLocation(program, 'point');
  gl.enableVertexAttribArray(point);
  gl.vertexAttribPointer(point, 4, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

  const at = (name: string) => gl.getUniformLocation(program, name);
  const [spin, time, formed] = [at('spin'), at('time'), at('formed')];
  gl.uniform1f(at('size'), Math.max(2, gl.drawingBufferWidth / 165));
  const [backAt, inkAt, accentAt] = [at('back'), at('ink'), at('accent')];
  return {
    colors(back, accent) {
      const b = rgb(back);
      gl.clearColor(...b, 1);
      gl.uniform3f(backAt, ...b);
      gl.uniform3f(inkAt, 1, 1, 1);
      gl.uniform3f(accentAt, ...rgb(accent));
    },
    draw(t, f, turn, tilt) {
      gl.uniform2f(spin, turn, tilt);
      gl.uniform1f(time, t);
      gl.uniform1f(formed, f);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, POINTS + DUST);
      gl.endFrameEXP();
    },
  };
}

/**
 * A turning 3D dumbbell made of points, which gathers itself from dust when it appears.
 * It stops drawing whenever it can't be seen. `back` must be dark and match what is behind it.
 */
export function Dumbbell({ size, back, accent, draggable = false, paused = false }: {
  size: number; back: string; accent: string; draggable?: boolean; paused?: boolean;
}) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const [awake, setAwake] = useState(true);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const motion = useRef({ turn: 0.7, speed: 0.45, time: 0, held: false });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAwake(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!drawing || reduced === null) return;
    drawing.colors(back, accent);
    const m = motion.current;
    const tilt = 0.32;
    if (reduced) return drawing.draw(0, 1, m.turn, tilt);
    if (!focused || !awake || paused) return;
    let before = 0;
    let id = requestAnimationFrame(function frame(now) {
      // After a pause, carry on from where it stopped.
      const dt = before ? Math.min((now - before) / 1000, 0.05) : 0;
      before = now;
      m.time += dt;
      if (!m.held) {
        m.turn += m.speed * dt;
        m.speed += (0.45 - m.speed) * Math.min(dt * 1.4, 1); // A flick eases back to the idle turn.
      }
      drawing.draw(m.time, Math.min(m.time / 1.8, 1), m.turn, tilt + Math.sin(m.time * 0.6) * 0.08);
      id = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(id);
  }, [drawing, reduced, focused, awake, paused, back, accent]);

  const [pan] = useState(() => {
    let from = 0;
    return PanResponder.create({
      // Only sideways drags, so the page still scrolls.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        from = motion.current.turn;
        motion.current.held = true;
      },
      onPanResponderMove: (_, g) => {
        motion.current.turn = from + g.dx * 0.012;
      },
      onPanResponderRelease: (_, g) => {
        motion.current.held = false;
        motion.current.speed = Math.max(-12, Math.min(12, g.vx * 12));
      },
      onPanResponderTerminate: () => {
        motion.current.held = false;
      },
    });
  });

  return (
    <View accessible accessibilityRole="image" accessibilityLabel="A turning dumbbell" style={{ width: size, height: size }}
      {...(draggable ? pan.panHandlers : { pointerEvents: 'none' as const })}>
      <GLView style={{ width: size, height: size }} msaaSamples={0} onContextCreate={(gl) => setDrawing(prepare(gl))} />
    </View>
  );
}
