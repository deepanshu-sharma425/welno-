import './storage';
import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { defaultTarget, findExercise, forGoal, minutesFor, toLog, type Routine, type RoutineItem } from '@/data/routines';
import type { Look } from '@/theme';
import { activeKcal, weightOn, type Sex } from './calories';
import { adapt } from './adapt';
import type { Gear } from '@/data/staples';
import type { WeightTarget } from './insights';
import { starters, type MealItem, type SavedMeal } from './meals';
import type { Food, FoodEntry, Macros } from './nutrition';
import { bestsIn, recordsBySet } from './records';
import { setsFrom, type SetRow } from './set-log';
import { setLog } from './set-store';
import { categoryOf, dayKey, restFor, type Feedback, type Goal, type ExerciseLog, type Muscle, type Part, type Rating, type Session, type SetEntry } from './training';

export type CoachNote = { summary: string; next: string[] };
export type Account = { id: string; name: string; email: string; /** The login ran out; data here is still theirs. */ expired?: boolean };
export type Active = {
  id: string;
  planId: string | null;
  title: string;
  plannedMinutes: number | null;
  startedAt: number;
  /** Milliseconds counted before the current run of the clock. */
  banked: number;
  /** Null while paused. */
  resumedAt: number | null;
  exercises: ExerciseLog[];
  /** When the current rest ends, and what comes after it. */
  restUntil?: number | null;
  upNext?: string;
  feedback?: Feedback;
};
type State = {
  sessions: Session[];
  routines: Routine[];
  /** The routine being created or edited. */
  draft: Routine | null;
  active: Active | null;
  notes: Record<string, CoachNote>;
  water: { day: string; count: number };
  /** What was eaten, by day key. */
  food: Record<string, FoodEntry[]>;
  customFoods: Food[];
  foodGoals: Macros;
  /** Days whose food isn't backed up yet. */
  foodPending: string[];
  customFoodsPending: boolean;
  savedMeals: SavedMeal[];
  mealsPending: boolean;
  /** Logged sets that are saved here but haven't reached the server. */
  setsWaiting: number;
  profile: {
    /** What to call them, when it isn't the name on the account. */
    name: string | null;
    kg: number;
    cm: number;
    /** Birth year, kept from the age they gave, and sex. Null when unknown; the calorie numbers are rougher then. */
    born: number | null;
    sex: Sex | null;
    /** The last weight set on each day, by day key. */
    weights: Record<string, number>;
    target: WeightTarget | null;
    units: 'Metric' | 'Imperial';
    goal: Goal;
    /** Days a week this person plans to train. */
    gymDays: number;
    /** What the workout generator may use, and how long it plans for. */
    gear: Gear[];
    minutes: number;
    /** True once first-time setup is finished. */
    ready: boolean;
  };
  profilePending: boolean;
  /** Belongs to the phone rather than the account. */
  look: Look;
  account: Account | null;
  /** The account's data couldn't be downloaded at login, so do that before backing anything up. */
  needsPull: boolean;
  /** Session ids not backed up yet. */
  pending: string[];
  routinesPending: boolean;
};

export type Profile = State['profile'];

const initial: State = {
  sessions: [], routines: [], draft: null, active: null, notes: {}, water: { day: '', count: 0 },
  food: {}, customFoods: [], foodGoals: { kcal: 2000, protein: 100, carbs: 250, fat: 65 }, foodPending: [], customFoodsPending: false,
  savedMeals: [], mealsPending: false, setsWaiting: 0,
  profile: { name: null, kg: 70, cm: 170, born: null, sex: null, weights: {}, target: null, units: 'Metric', goal: 'Build muscle', gymDays: 3, gear: ['Dumbbells', 'Barbell', 'Bench', 'Cables', 'Machines', 'Pull-up bar'], minutes: 45, ready: false }, profilePending: false,
  look: { mode: 'System', accent: 'Red', haptics: true, vivid: true, alerts: true }, account: null, needsPull: false, pending: [], routinesPending: false,
};
const PREFIX = 'fitness.';
const keys = Object.keys(initial) as (keyof State)[];
// API routes and static rendering have no storage.
const storage = typeof localStorage === 'undefined' ? null : localStorage;

function load(): State {
  const state = { ...initial };
  if (!storage) return state;
  for (const key of keys) {
    const saved = storage.getItem(PREFIX + key);
    if (!saved) continue;
    try {
      const value = JSON.parse(saved);
      // Settings added since this was saved keep their defaults.
      Object.assign(state, { [key]: key === 'profile' || key === 'look' ? { ...initial[key], ...value } : value });
    } catch {
      console.warn(`Ignoring unreadable saved data: ${key}`);
    }
  }
  if (state.savedMeals === initial.savedMeals) state.savedMeals = starters();
  return state;
}

let state = load();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

const unsaved = new Set<keyof State>();
let saving: ReturnType<typeof setTimeout> | undefined;
function save() {
  clearTimeout(saving);
  saving = undefined;
  for (const key of unsaved) storage?.setItem(PREFIX + key, JSON.stringify(state[key]));
  unsaved.clear();
}
// Never leave the app with something unwritten.
AppState.addEventListener('change', (next) => {
  if (next !== 'active') save();
});
if (typeof window !== 'undefined') window.addEventListener?.('pagehide', save);

/** Updates the screen first, then writes the parts that changed, once per burst of changes. */
export function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const key of Object.keys(patch) as (keyof State)[]) unsaved.add(key);
  saving ??= setTimeout(save, 40);
  listeners.forEach((fn) => fn());
}
export const get = () => state;
export const nameOf = (s: State) => s.profile.name ?? s.account?.name ?? '';

/** Re-renders only when the selected value changes. Select stored values; don't build new objects here. */
export const useStore = <T,>(select: (s: State) => T): T =>
  useSyncExternalStore(subscribe, () => select(state), () => select(initial));

/** Leaves the phone as if newly installed, apart from how the app looks. */
export function clearAccountData() {
  setLog.clear();
  set({ ...initial, savedMeals: starters(), look: state.look });
}

/** How many kinds of change are still only on this phone. */
export const unsent = (s: State) =>
  s.pending.length + s.foodPending.length + s.setsWaiting + Number(s.routinesPending || s.customFoodsPending || s.mealsPending || s.profilePending);

/** The server accepts about two years of these. */
const WEIGH_INS = 700;
export function saveProfile(patch: Partial<Omit<Profile, 'weights'>>) {
  const profile = { ...state.profile, ...patch };
  if (patch.kg !== undefined) {
    const kept = Object.entries({ ...profile.weights, [dayKey(Date.now())]: patch.kg }).sort(([a], [b]) => a.localeCompare(b));
    profile.weights = Object.fromEntries(kept.slice(-WEIGH_INS));
  }
  set({ profile, profilePending: true });
}
/** Removes a weigh-in entered by mistake. The newest one left becomes the current weight. */
export function deleteWeighIn(day: string) {
  const weights = { ...state.profile.weights };
  delete weights[day];
  const newest = Object.keys(weights).sort().at(-1);
  if (newest) set({ profile: { ...state.profile, weights, kg: weights[newest] }, profilePending: true });
}
export const saveFoodGoals = (foodGoals: Macros) => set({ foodGoals, profilePending: true });
export const setLook = (patch: Partial<Look>) => set({ look: { ...state.look, ...patch } });

// Water
export const waterOn = (day: string, w: State['water']) => (w.day === day ? w.count : 0);
export const addWater = (n: number) => {
  const day = dayKey(Date.now());
  set({ water: { day, count: waterOn(day, state.water) + n } });
};

// Food
const setDay = (day: string, entries: FoodEntry[]) =>
  set({ food: { ...state.food, [day]: entries }, foodPending: [...new Set([...state.foodPending, day])] });
export function saveEntry(day: string, entry: Omit<FoodEntry, 'id'> & { id?: string }) {
  const entries = state.food[day] ?? [];
  const { id } = entry;
  setDay(day, id ? entries.map((e) => (e.id === id ? { ...entry, id } : e)) : [...entries, { ...entry, id: randomUUID() }]);
}
export const deleteEntry = (day: string, id: string) => setDay(day, (state.food[day] ?? []).filter((e) => e.id !== id));
export const addCustomFood = (food: Food) =>
  set({ customFoods: [food, ...state.customFoods.filter((f) => f.name !== food.name)], customFoodsPending: true });

// Saved meals
/** Logs everything in a meal, and moves a saved one to the front. Returns the new entries' ids, so it can be undone. */
export function logMeal(day: string, meal: FoodEntry['meal'], { id, items }: { id?: string; items: MealItem[] }) {
  const saved = state.savedMeals.find((m) => m.id === id);
  if (saved && saved !== state.savedMeals[0]) set({ savedMeals: [saved, ...state.savedMeals.filter((m) => m !== saved)], mealsPending: true });
  const entries = items.map((i) => ({ ...i, meal, id: randomUUID() }));
  setDay(day, [...(state.food[day] ?? []), ...entries]);
  return entries.map((e) => e.id);
}
export const removeEntries = (day: string, ids: string[]) => setDay(day, (state.food[day] ?? []).filter((e) => !ids.includes(e.id)));
export const saveMeal = (name: string, items: MealItem[]) =>
  set({ savedMeals: [{ id: randomUUID(), name, items: items.map(({ food, portion, count }) => ({ food, portion, count })) }, ...state.savedMeals], mealsPending: true });
export const deleteMeal = (id: string) => set({ savedMeals: state.savedMeals.filter((m) => m.id !== id), mealsPending: true });

// Active workout
/** A routine as it stands today: fitted to the goal, with the sets that ratings have added or taken away. */
export function planFor(r: Routine, goal: Goal, sessions: Session[], now: number) {
  const fitted = forGoal(r, goal);
  const { items, changes } = adapt(fitted.items, r.id, sessions, now);
  return { routine: { ...fitted, items }, changes };
}
function begin(title: string, items: RoutineItem[] = [], planId: string | null = null) {
  const now = Date.now();
  set({
    active: {
      id: randomUUID(), planId, title, plannedMinutes: items.length ? minutesFor({ items }, state.profile.goal) : null,
      startedAt: now, banked: 0, resumedAt: now, exercises: items.map(toLog),
    },
  });
}
export function startWorkout(plan?: Routine) {
  if (!plan) return begin('My workout');
  const { routine } = planFor(plan, state.profile.goal, state.sessions, Date.now());
  begin(routine.title, routine.items, routine.id);
}
/** Starts a workout that isn't one of the routines. */
export const startBuilt = (title: string, items: RoutineItem[]) => begin(title, items);

/** Records how a muscle felt, in the workout under way or in a finished one. */
export function rateMuscle(muscle: Muscle, rating: Rating, sessionId?: string) {
  const add = (feedback?: Feedback): Feedback => ({ ...feedback, [muscle]: { ...feedback?.[muscle], ...rating } });
  if (sessionId) {
    set({
      sessions: state.sessions.map((s) => (s.id === sessionId ? { ...s, feedback: add(s.feedback) } : s)),
      pending: [...new Set([...state.pending, sessionId])],
    });
  } else if (state.active) set({ active: { ...state.active, feedback: add(state.active.feedback) } });
}
export function discardWorkout() {
  if (state.active) setLog.discard(state.active.id, Date.now());
  set({ active: null, setsWaiting: setLog.waiting() });
}
export const elapsedMs = (a: Active, now = Date.now()) => a.banked + (a.resumedAt === null ? 0 : Math.max(now - a.resumedAt, 0));

export function toggleClock() {
  const a = state.active;
  if (!a) return;
  set({ active: { ...a, banked: elapsedMs(a), resumedAt: a.resumedAt === null ? Date.now() : null } });
}

/** Changes an exercise's sets. They go to the set log straight away, so nothing is lost if the app closes. */
const editExercise = (name: string, edit: (sets: SetEntry[]) => SetEntry[]) => {
  const a = state.active;
  const exercise = a?.exercises.find((e) => e.name === name);
  if (!a || !exercise) return;
  const sets = edit(exercise.sets);
  setLog.save(a, name, sets, Date.now());
  set({ active: { ...a, exercises: a.exercises.map((e) => (e === exercise ? { ...e, sets } : e)) }, setsWaiting: setLog.waiting() });
};
export const setRest = (restUntil: number | null) => {
  if (state.active) set({ active: { ...state.active, restUntil } });
};
/** Starts the rest that suits this exercise, unless every planned set is done. */
function rest(name: string) {
  const a = state.active;
  const done = a?.exercises.find((e) => e.name === name);
  if (!a || !done) return;
  const next = [done, ...a.exercises].find((e) => e.sets.length < e.target.sets);
  set({
    active: {
      ...a, restUntil: next ? Date.now() + restFor(done, state.profile.goal) * 1000 : null,
      upNext: next && `Set ${next.sets.length + 1} of ${next.target.sets}, ${next.name}`,
    },
  });
}
/** Logs a set and starts the rest timer. More than one part makes it a drop set. Returns the record it broke, if any. */
export function logSet(name: string, parts: Part[]) {
  editExercise(name, (s) => [...s, { parts }]);
  rest(name);
  const sets = state.active?.exercises.find((e) => e.name === name)?.sets ?? [];
  return recordsBySet(sets, bestsIn(name, state.sessions)).at(-1) ?? null;
}
/** Carries the last set on with another weight. */
export function logDrop(name: string, part: Part) {
  editExercise(name, (s) => s.map((x, i) => (i === s.length - 1 ? { parts: [...x.parts, part] } : x)));
  rest(name);
}
/** Removes the last drop, or the last set if it has no drops. */
export const undoSet = (name: string) =>
  editExercise(name, (s) => {
    const last = s.at(-1);
    if (!last) return s;
    return last.parts.length > 1 ? [...s.slice(0, -1), { parts: last.parts.slice(0, -1) }] : s.slice(0, -1);
  });
export const removeExercise = (name: string) => {
  const a = state.active;
  if (a) set({ active: { ...a, exercises: a.exercises.filter((e) => e.name !== name) } });
};

/** Goes up when the calorie method changes. Workouts counted with an older one are counted again, so they stay comparable. */
const KCAL_VERSION = 3;
export function countKcal(s: Session, { weights, kg, cm }: Profile = state.profile): Session {
  return { ...s, kcalV: KCAL_VERSION, kcal: activeKcal(s, { kg: weightOn(weights, dayKey(s.startedAt), kg), cm }) };
}
export const needsCount = (s: Session) => s.kcalV !== KCAL_VERSION;

export function finishWorkout(effort: number): string | null {
  const a = state.active;
  if (!a) return null;
  const seconds = Math.round(elapsedMs(a) / 1000);
  const category = categoryOf(a.exercises.map((e) => e.kind));
  const session = countKcal({
    id: a.id, planId: a.planId, goal: state.profile.goal, title: a.title, category, plannedMinutes: a.plannedMinutes, startedAt: a.startedAt,
    seconds, effort, kcal: 0, exercises: a.exercises, ...(a.feedback && { feedback: a.feedback }),
  });
  set({ sessions: [session, ...state.sessions], active: null, pending: [...state.pending, session.id] });
  return session.id;
}

// Tapping an exercise in the library adds it to the routine being edited or the active workout, or takes it out again.
export function toggleExercise(to: 'workout' | 'routine', item: RoutineItem) {
  const { active: a, draft: d } = state;
  if (to === 'routine' && d) {
    const has = d.items.some((i) => i.name === item.name);
    set({ draft: { ...d, items: has ? d.items.filter((i) => i.name !== item.name) : [...d.items, item] } });
  } else if (to === 'workout' && a) {
    const existing = a.exercises.find((e) => e.name === item.name);
    if (!existing) set({ active: { ...a, exercises: [...a.exercises, toLog(item)] } });
    else if (!existing.sets.length) removeExercise(item.name); // Logged sets are never thrown away from here.
  }
}

// Routines
export const editRoutine = (r?: Routine) =>
  set({ draft: r ?? { id: randomUUID(), title: '', summary: 'Your routine', items: [], custom: true } });
/** Keeps a generated workout as a routine. */
export const keepRoutine = (title: string, items: RoutineItem[]) =>
  set({ routines: [{ id: randomUUID(), title, summary: 'Built for you', items, custom: true }, ...state.routines], routinesPending: true });
export function saveDraft() {
  const d = state.draft;
  if (!d) return;
  const saved = { ...d, title: d.title.trim() };
  const exists = state.routines.some((r) => r.id === d.id);
  set({
    routines: exists ? state.routines.map((r) => (r.id === d.id ? saved : r)) : [saved, ...state.routines],
    draft: null, routinesPending: true,
  });
}
export const deleteRoutine = (id: string) =>
  set({ routines: state.routines.filter((r) => r.id !== id), draft: null, routinesPending: true });

/** Picks up a workout from its logged sets alone. */
export function resumeFrom(rows: SetRow[]) {
  const [first] = rows;
  if (!first || state.active) return;
  const workout = { id: first.workoutId, title: first.title, startedAt: first.startedAt };
  const exercises = [...setsFrom(rows)].flatMap(([name, sets]) => {
    const exercise = findExercise(name);
    if (!exercise) return [];
    const target = defaultTarget(exercise);
    setLog.save(workout, name, sets, Date.now());
    return [{ ...toLog({ name, ...target, sets: Math.max(target.sets, sets.length) }), sets }];
  });
  if (!exercises.length) return;
  set({
    active: { ...workout, planId: null, plannedMinutes: null, banked: 0, resumedAt: workout.startedAt, exercises },
    setsWaiting: setLog.waiting(),
  });
}

// Tidy up what was saved before this launch.
if (storage) {
  const { active: a, sessions } = state;
  const rows = a ? setLog.rows(a.id) : [];
  if (a && rows.length) {
    // Sets are written to their own table first, so after a crash that table is right and the saved screen may be behind.
    const logged = setsFrom(rows);
    set({ active: { ...a, exercises: a.exercises.map((e) => ({ ...e, sets: logged.get(e.name) ?? [] })) } });
  } else if (a) for (const e of a.exercises) setLog.save(a, e.name, e.sets, Date.now());
  const waiting = setLog.waiting();
  if (waiting !== state.setsWaiting) set({ setsWaiting: waiting });
  const old = sessions.filter(needsCount).map((s) => s.id);
  if (old.length) set({ sessions: sessions.map((s) => (needsCount(s) ? countKcal(s) : s)), pending: [...new Set([...state.pending, ...old])] });
}
