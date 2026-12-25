import { useEffect, useRef, useState } from 'react';
import { AppState, PanResponder, View } from 'react-native';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { useIsFocused } from 'expo-router';
import { tick } from '@/lib/haptics';
import { useReducedMotion } from '@/lib/hooks';
import { COUNT, STRIDE, type Model } from '@/models/cloud';
import { fragment, PARTS, vertex } from '@/models/shader';

const DUST = 140;
const TILT = 0.32;
const IDLE = 0.45;
/** Phones with 120 Hz screens would otherwise draw twice as often for no visible gain. */
const FRAME = 10;
const EIGHTH = Math.PI / 4;

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];

/** Colours for each part of a model, in order. `glow` dims or lifts a part, and is 1 when left out. */
export type Paint = { color: string; glow?: number }[];
const flatten = (paint: Paint) => {
  const out = new Float32Array(PARTS * 4);
  for (let i = 0; i < PARTS; i++) {
    const { color, glow = 1 } = paint[Math.min(i, paint.length - 1)];
    out.set([...rgb(color), glow], i * 4);
  }
  return out;
};

type Drawing = {
  load: (model: Model) => void;
  colors: (back: string, accent: string) => void;
  draw: (frame: { time: number; formed: number; turn: number; tilt: number; paint: Float32Array }) => void;
};

function prepare(gl: ExpoWebGLRenderingContext): Drawing | null {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn('3D shader failed', gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);

  const [now, before] = [gl.createBuffer(), gl.createBuffer()];
  const [point, face, old] = ['point', 'face', 'old'].map((name) => gl.getAttribLocation(program, name));
  const at = (name: string) => gl.getUniformLocation(program, name);
  const [spin, lean, time, formed, solid, morph, sparkle, paintAt] = ['spin', 'lean', 'time', 'formed', 'solid', 'morph', 'sparkle', 'paint'].map(at);
  gl.uniform1f(at('size'), Math.max(2, gl.drawingBufferWidth / 165));
  const [backAt, accentAt] = [at('back'), at('accent')];
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.depthFunc(gl.LEQUAL);
  gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);

  let shown: Float32Array | null = null;
  return {
    load(model) {
      const cloud = new Float32Array((COUNT + DUST) * STRIDE);
      cloud.set(model.points);
      // Loose specks around it, marked by a brightness above 1.5.
      for (let i = COUNT; i < COUNT + DUST; i++) cloud.set([Math.sin(i * 12.9) * 1.7, Math.sin(i * 78.2) * 1.5, Math.sin(i * 37.7) * 1.2, 2], i * STRIDE);
      const bytes = STRIDE * 4;
      gl.bindBuffer(gl.ARRAY_BUFFER, before);
      gl.bufferData(gl.ARRAY_BUFFER, shown ?? cloud, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(old);
      gl.vertexAttribPointer(old, 3, gl.FLOAT, false, bytes, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, now);
      gl.bufferData(gl.ARRAY_BUFFER, cloud, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(point);
      gl.vertexAttribPointer(point, 4, gl.FLOAT, false, bytes, 0);
      gl.enableVertexAttribArray(face);
      gl.vertexAttribPointer(face, 4, gl.FLOAT, false, bytes, 16);
      gl.uniform1f(morph, shown ? 1 : 0);
      gl.uniform1f(solid, model.solid ? 1 : 0);
      gl.uniform1f(sparkle, model.solid ? 0 : 1);
      gl.uniform2f(lean, model.lean ? 0.88 : 1, model.lean ? 0.47 : 0);
      if (model.solid) gl.enable(gl.DEPTH_TEST);
      else gl.disable(gl.DEPTH_TEST);
      shown = cloud;
    },
    colors(back, accent) {
      const b = rgb(back);
      gl.clearColor(...b, 1);
      gl.uniform3f(backAt, ...b);
      gl.uniform3f(accentAt, ...rgb(accent));
    },
    draw(f) {
      gl.uniform2f(spin, f.turn, f.tilt);
      gl.uniform1f(time, f.time);
      gl.uniform1f(formed, f.formed);
      gl.uniform4fv(paintAt, f.paint);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawArrays(gl.POINTS, 0, COUNT + DUST);
      gl.endFrameEXP();
    },
  };
}

type Props = {
  model: Model; size: number; paint: Paint;
  /** Must be dark and match what is behind it. */
  back: string; accent: string;
  /** Read out instead of the picture. */
  label: string;
  draggable?: boolean; paused?: boolean;
  /** Turns to this angle and stays there. Null keeps it turning by itself. */
  facing?: number | null;
  tilt?: number;
  /** Called when this device can't draw it, so something else can take its place. */
  onFail?: () => void;
};

/**
 * A turning 3D model made of points. It gathers itself from dust when it appears, and flows into the next model when
 * `model` changes. It stops drawing whenever it can't be seen.
 */
export function PointModel({ model, size, paint, back, accent, label, draggable = false, paused = false, facing = null, tilt = TILT, onFail }: Props) {
  const reduced = useReducedMotion();
  const focused = useIsFocused();
  const [awake, setAwake] = useState(true);
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const motion = useRef({
    turn: 0.7, speed: IDLE, time: 0, formed: 0, morphs: 0, held: false, /** Dragged since it was last told where to face. */ free: false,
    paint: null as Float32Array | null, still: null as (() => void) | null,
  });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setAwake(s === 'active'));
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!drawing) return;
    drawing.load(model);
    motion.current.formed = 0;
    motion.current.morphs++;
  }, [drawing, model]);

  useEffect(() => {
    motion.current.free = false;
  }, [facing]);

  useEffect(() => {
    if (!drawing || reduced === null) return;
    drawing.colors(back, accent);
    const m = motion.current;
    const wanted = flatten(paint);
    if (reduced) {
      if (facing !== null && !m.free) m.turn = facing;
      m.still = () => drawing.draw({ time: 0, formed: 1, turn: m.turn, tilt, paint: wanted });
      return m.still();
    }
    m.still = null;
    m.paint ??= wanted.slice();
    if (!focused || !awake || paused) return;
    const colors = m.paint;
    let before = 0;
    let id = requestAnimationFrame(function frame(now) {
      id = requestAnimationFrame(frame);
      if (before && now - before < FRAME) return;
      // After a pause, carry on from where it stopped.
      const dt = before ? Math.min((now - before) / 1000, 0.05) : 0;
      before = now;
      m.time += dt;
      m.formed = Math.min(m.formed + dt / (m.morphs > 1 ? 1.1 : 1.8), 1);
      const ease = (rate: number) => Math.min(dt * rate, 1);
      for (let i = 0; i < colors.length; i++) colors[i] += (wanted[i] - colors[i]) * ease(7);
      if (!m.held) {
        if (facing !== null && !m.free) {
          const off = facing + Math.sin(m.time * 0.8) * 0.16 - m.turn;
          // The short way round.
          m.turn += (off - Math.round(off / (Math.PI * 2)) * Math.PI * 2) * ease(5);
        } else {
          m.turn += m.speed * dt;
          m.speed += ((facing === null ? IDLE : 0) - m.speed) * ease(1.4); // A flick eases back to the idle turn.
        }
      }
      drawing.draw({ time: m.time, formed: m.formed, turn: m.turn, tilt: tilt + Math.sin(m.time * 0.6) * tilt * 0.25, paint: colors });
    });
    return () => cancelAnimationFrame(id);
  }, [drawing, reduced, focused, awake, paused, back, accent, paint, facing, tilt, model]);

  const [pan] = useState(() => {
    let from = 0;
    let notch = 0;
    return PanResponder.create({
      // Only sideways drags, so the page still scrolls.
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 && Math.abs(g.dx) > Math.abs(g.dy),
      onPanResponderGrant: () => {
        const m = motion.current;
        from = m.turn;
        notch = Math.round(from / EIGHTH);
        m.held = true;
        m.free = true;
      },
      onPanResponderMove: (_, g) => {
        const m = motion.current;
        m.turn = from + g.dx * 0.012;
        // A click every eighth of a turn, firmer when it's square on.
        const next = Math.round(m.turn / EIGHTH);
        if (next !== notch) tick(next % 2 === 0);
        notch = next;
        m.still?.();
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
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size }}
      {...(draggable ? pan.panHandlers : { pointerEvents: 'none' as const })}>
      <GLView style={{ width: size, height: size }} msaaSamples={0} onContextCreate={(gl) => {
        const ready = prepare(gl);
        if (ready) setDrawing(ready);
        else onFail?.();
      }} />
    </View>
  );
}
