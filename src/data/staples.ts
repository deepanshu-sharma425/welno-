import type { Muscle } from '../lib/training.ts';

/** What someone can tick in the workout generator. Bodyweight work is always possible. */
export const gear = ['Dumbbells', 'Barbell', 'Bench', 'Cables', 'Machines', 'Pull-up bar', 'Kettlebells', 'Bands'] as const;
export type Gear = (typeof gear)[number];

const both = (a: Gear, b: Gear): Gear[] => [a, b];
const [D, B, C, M, P, K, R]: Gear[][] = [['Dumbbells'], ['Barbell'], ['Cables'], ['Machines'], ['Pull-up bar'], ['Kettlebells'], ['Bands']];
const NONE: Gear[] = [];
const [DB, BB] = [both('Dumbbells', 'Bench'), both('Barbell', 'Bench')];

/**
 * Well-known exercises for each muscle, best first, with everything each one needs. The full library also holds
 * strongman lifts, jumps and oddities that nobody should be handed at random.
 */
export const staples: Partial<Record<Muscle, [name: string, needs: Gear[]][]>> = {
  chest: [
    ['Barbell Bench Press - Medium Grip', BB], ['Dumbbell Bench Press', DB], ['Incline Dumbbell Press', DB], ['Machine Bench Press', M],
    ['Barbell Incline Bench Press - Medium Grip', BB], ['Cable Crossover', C], ['Butterfly', M], ['Dumbbell Flyes', DB], ['Pushups', NONE],
    ['Standing Cable Chest Press', C], ['Alternating Floor Press', K], ['Push-Up Wide', NONE], ['Incline Push-Up', NONE],
  ],
  'upper-back': [
    ['Bent Over Barbell Row', B], ['Wide-Grip Lat Pulldown', C], ['Pullups', P], ['Seated Cable Rows', C], ['One-Arm Dumbbell Row', DB],
    ['Bent Over Two-Dumbbell Row', D], ['Chin-Up', P], ['Leverage High Row', M], ['Dumbbell Incline Row', DB], ['Underhand Cable Pulldowns', C],
    ['Leverage Iso Row', M], ['One-Arm Kettlebell Row', K], ['Straight-Arm Pulldown', C],
  ],
  quadriceps: [
    ['Barbell Squat', B], ['Leg Press', M], ['Goblet Squat', K], ['Dumbbell Squat', D], ['Dumbbell Lunges', D], ['Leg Extensions', M], ['Hack Squat', M],
    ['Split Squat with Dumbbells', DB], ['Barbell Walking Lunge', B], ['Bodyweight Squat', NONE], ['Bodyweight Walking Lunge', NONE], ['Squats - With Bands', R],
  ],
  hamstring: [
    ['Romanian Deadlift', B], ['Lying Leg Curls', M], ['Stiff-Legged Dumbbell Deadlift', D], ['Seated Leg Curl', M], ['Stiff-Legged Barbell Deadlift', B],
    ['Kettlebell One-Legged Deadlift', K], ['Band Good Morning', R],
  ],
  gluteal: [
    ['Barbell Hip Thrust', BB], ['Barbell Deadlift', B], ['Pull Through', C], ['Barbell Glute Bridge', B], ['Single Leg Glute Bridge', NONE],
    ['One-Legged Cable Kickback', C], ['Butt Lift (Bridge)', NONE], ['Glute Kickback', NONE], ['Thigh Abductor', M],
  ],
  deltoids: [
    ['Standing Military Press', B], ['Seated Dumbbell Press', DB], ['Side Lateral Raise', D], ['Standing Dumbbell Press', D], ['Machine Shoulder (Military) Press', M],
    ['Face Pull', C], ['Reverse Flyes', D], ['Reverse Machine Flyes', M], ['Cable Seated Lateral Raise', C], ['Two-Arm Kettlebell Military Press', K],
    ['Shoulder Press - With Bands', R], ['Band Pull Apart', R],
  ],
  triceps: [
    ['Triceps Pushdown', C], ['Close-Grip Barbell Bench Press', BB], ['Standing Dumbbell Triceps Extension', D], ['Triceps Pushdown - Rope Attachment', C],
    ['Dip Machine', M], ['Tricep Dumbbell Kickback', D], ['Cable Rope Overhead Triceps Extension', C], ['Bench Dips', ['Bench']],
    ['Kettlebell Overhead Triceps Extension', K], ['Band Skull Crusher', R], ['Push-Ups - Close Triceps Position', NONE],
  ],
  biceps: [
    ['Barbell Curl', B], ['Dumbbell Bicep Curl', D], ['Standing Biceps Cable Curl', C], ['Hammer Curls', D], ['Incline Dumbbell Curl', DB],
    ['Machine Bicep Curl', M], ['Concentration Curls', D], ['Cable Hammer Curls - Rope Attachment', C],
  ],
  abs: [
    ['Cable Crunch', C], ['Plank', NONE], ['Alternating Hanging Knee Raises', P], ['Reverse Crunch', NONE], ['Dead Bug', NONE], ['Pallof Press', C], ['Crunches', NONE],
    ['Russian Twist', NONE], ['Side Bridge', NONE], ['Air Bike', NONE],
  ],
  calves: [['Standing Calf Raises', M], ['Seated Calf Raise', M], ['Standing Barbell Calf Raise', B], ['Standing Dumbbell Calf Raise', D], ['Calf Raises - With Bands', R]],
  trapezius: [['Dumbbell Shrug', D], ['Barbell Shrug', B], ['Cable Shrugs', C], ['Leverage Shrug', M], ['Scapular Pull-Up', P]],
  forearm: [['Palms-Up Barbell Wrist Curl Over A Bench', BB], ['Palms-Up Dumbbell Wrist Curl Over A Bench', DB], ['Cable Wrist Curl', C]],
  adductors: [['Thigh Adductor', M], ['Cable Hip Adduction', C], ['Band Hip Adductions', R]],
};
