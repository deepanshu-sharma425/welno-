import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';
import { categoryOf, restFor, type Category, type ExerciseLog, type Goal, type Kind, type Muscle, type Part } from '@/lib/training';
import rows from './exercises.json';

export type IconName = ComponentProps<typeof Ionicons>['name'];
export type Exercise = { name: string; equipment: string; kind: Kind; primary: Muscle[]; secondary: Muscle[] };
export type Target = Part & { sets: number };
export type RoutineItem = Target & { name: string };
export type Routine = { id: string; title: string; summary: string; items: RoutineItem[]; custom?: boolean };

export const exercises: Exercise[] = (rows as [string, string, Kind, Muscle[], Muscle[]][]).map(
  ([name, equipment, kind, primary, secondary]) => ({ name, equipment, kind, primary, secondary }),
);
const byName = new Map(exercises.map((e) => [e.name, e]));
const position = new Map(exercises.map((e, i) => [e.name, i]));
/** Place in exercises.json, which the pictures and how-to steps share. */
export const exerciseIndex = (name: string) => position.get(name) ?? -1;
export const findExercise = (name: string) => byName.get(name);

export const goals = { minutes: 30, steps: 10000, water: 8 };

const startKg: Record<string, number> = {
  Barbell: 20, Dumbbell: 10, 'EZ bar': 10, Kettlebells: 12.5, Cable: 15, Machine: 20, 'Medicine ball': 5,
};

export function defaultTarget(e: Exercise): Target {
  if (e.kind === 'cardio') return { sets: 1, reps: 0, kg: 0, seconds: 600 };
  if (e.kind === 'stretch') return { sets: 2, reps: 0, kg: 0, seconds: 30 };
  if (/plank/i.test(e.name)) return { sets: 3, reps: 0, kg: 0, seconds: 45 };
  return { sets: 3, reps: 10, kg: startKg[e.equipment] ?? 0, seconds: 0 };
}

export function toLog({ name, sets, reps, kg, seconds }: RoutineItem): ExerciseLog {
  const e = findExercise(name);
  return {
    name, kind: e?.kind ?? 'reps', primary: e?.primary ?? [], secondary: e?.secondary ?? [],
    target: { sets, reps, kg, seconds }, sets: [],
  };
}

export const categoryFor = (r: Routine): Category => categoryOf(r.items.map((i) => findExercise(i.name)?.kind ?? 'reps'));

/** Each set takes its work, the rest that suits the exercise, and half a minute to set up. Timed work only needs 20 seconds between. */
export const minutesFor = (r: Routine, goal: Goal = 'Build muscle') =>
  Math.max(1, Math.round(r.items.reduce((n, i) => {
    const e = findExercise(i.name);
    const between = i.seconds || !e ? 20 : restFor(e, goal) + 30;
    return n + i.sets * ((i.seconds || i.reps * 3.5) + between);
  }, 0) / 60));

const lift = (name: string, sets: number, reps: number, kg = 0): RoutineItem => ({ name, sets, reps, kg, seconds: 0 });
const timed = (name: string, sets: number, seconds: number): RoutineItem => ({ name, sets, reps: 0, kg: 0, seconds });

export const builtIn: Routine[] = [
  {
    id: 'upper-body', title: 'Upper body power', summary: 'Heavy presses and pulls with full rest between sets.',
    items: [lift('Barbell Bench Press - Medium Grip', 4, 8, 40), lift('Bent Over Barbell Row', 4, 10, 35),
      lift('Standing Military Press', 3, 10, 25), lift('Pullups', 3, 6), timed('Plank', 3, 45)],
  },
  {
    id: 'legs', title: 'Leg day basics', summary: 'Squat, hinge, lunge and calves.',
    items: [lift('Barbell Squat', 4, 8, 50), lift('Romanian Deadlift', 3, 10, 40), lift('Dumbbell Lunges', 3, 12, 10),
      lift('Lying Leg Curls', 3, 12, 25), lift('Standing Calf Raises', 3, 15, 30)],
  },
  {
    id: 'dumbbells', title: 'Full body dumbbells', summary: 'One pair of dumbbells, every major muscle.',
    items: [lift('Goblet Squat', 3, 12, 15), lift('Dumbbell Bench Press', 3, 10, 15), lift('One-Arm Dumbbell Row', 3, 10, 15),
      lift('Side Lateral Raise', 3, 12, 5), lift('Dumbbell Bicep Curl', 3, 12, 10)],
  },
  {
    id: 'pull-arms', title: 'Back and arms', summary: 'Pulldowns, rows and arm work. Good for drop sets.',
    items: [lift('Wide-Grip Lat Pulldown', 4, 10, 40), lift('Seated Cable Rows', 3, 10, 40), lift('Face Pull', 3, 15, 15),
      lift('Dumbbell Bicep Curl', 3, 12, 10), lift('Triceps Pushdown', 3, 12, 20)],
  },
  {
    id: 'core', title: 'Core without equipment', summary: 'Short floor session you can do anywhere.',
    items: [timed('Plank', 3, 45), lift('Dead Bug', 3, 10), lift('Russian Twist', 3, 20), lift('Crunches', 3, 15)],
  },
  {
    id: 'intervals', title: 'Treadmill intervals', summary: 'Easy jogs around short, hard runs.',
    items: [timed('Jogging, Treadmill', 1, 360), timed('Running, Treadmill', 8, 60), timed('Rope Jumping', 3, 60)],
  },
  {
    id: 'ride', title: 'Steady ride', summary: 'A conversational pace that builds your aerobic base.',
    items: [timed('Bicycling, Stationary', 3, 900)],
  },
  {
    id: 'hips', title: 'Hip and back reset', summary: 'Gentle stretches for after a long day of sitting.',
    items: [timed('Cat Stretch', 2, 60), timed('Kneeling Hip Flexor', 2, 60), timed("World's Greatest Stretch", 2, 60),
      timed("Child's Pose", 2, 90)],
  },
];

export const categoryIcon: Record<Category, IconName> = { Strength: 'barbell', Cardio: 'flame', Mobility: 'body' };

/**
 * Ready-made plans are written for building muscle. For strength, weighted lifts get heavier with fewer reps;
 * for fat loss, lighter with more. The user's own routines are never changed.
 */
export function forGoal(r: Routine, goal: Goal): Routine {
  if (r.custom || goal === 'Build muscle') return r;
  const strong = goal === 'Get stronger';
  const round = (kg: number) => Math.max(2.5, Math.round(kg / 2.5) * 2.5);
  return {
    ...r,
    items: r.items.map((i) => (i.kg > 0
      ? { ...i, reps: strong ? 5 : 15, sets: strong ? i.sets + 1 : i.sets, kg: round(i.kg * (strong ? 1.15 : 0.85)) }
      : i)),
  };
}
