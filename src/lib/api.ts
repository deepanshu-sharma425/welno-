import { averageKg, previousOf, setCount, volumeKg, type ExerciseLog, type Session } from './training';
import type { Assessment } from '@/ml/coach';
import type { SavedMeal } from './meals';
import type { Food, FoodEntry, Macros } from './nutrition';
import type { SetRow } from './set-log';
import { setLog } from './set-store';
import type { Routine } from '@/data/routines';
import { sessionHeaders } from './auth-client';
import { describeNext, describeSet, duration, weightIn, type Weight } from './format';
import { outcome } from './progression';
import { countKcal, get, needsCount, resumeFrom, set, unsent, type CoachNote, type Profile } from './store';

async function call<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(await sessionHeaders()) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const { account } = get();
  if (response.status === 401 && account) set({ account: { ...account, expired: true } });
  if (!response.ok) throw new Error(`${path} returned ${response.status}`);
  return response.json() as Promise<T>;
}

const BATCH = 20;
let syncing: Promise<boolean> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const [SOONEST, LATEST] = [5_000, 300_000];
let retryIn = SOONEST;

/** Backs up anything new. Resolves to false when offline, and then tries again by itself, less and less often. */
export function sync(): Promise<boolean> {
  clearTimeout(timer);
  return (syncing ??= push().then((ok) => {
    const { account } = get();
    if (ok) retryIn = SOONEST;
    if (unsent(get()) && account && !account.expired) {
      // After a success, whatever is left was changed while the last request was on its way.
      timer = setTimeout(() => void sync(), ok ? 1_000 : retryIn);
      if (!ok) retryIn = Math.min(retryIn * 2, LATEST);
    }
    return ok;
  }).finally(() => (syncing = null)));
}
/** The connection came back, so don't wait for the next retry. */
export function syncNow() {
  retryIn = SOONEST;
  void sync();
}
/** For changes that come in bursts, such as sets. */
export function syncSoon() {
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), 1_500);
}

async function push(): Promise<boolean> {
  const { account } = get();
  if (!account || account.expired) return false;
  try {
    if (get().needsPull) await pull();
    for (let rows = setLog.pending(100); rows.length; rows = setLog.pending(100)) {
      await call('/api/sets', { sets: rows });
      setLog.sent(rows); // A set changed while this was in flight stays unsent.
      set({ setsWaiting: setLog.waiting() });
    }
    if (get().profilePending) {
      const { profile, foodGoals } = get();
      await call('/api/profile', { profile: { ...profile, foodGoals } });
      set({ profilePending: get().profile !== profile || get().foodGoals !== foodGoals });
    }
    while (get().pending.length || get().routinesPending) {
      const { pending, sessions, routines } = get();
      const batch = pending.slice(0, BATCH);
      await call('/api/workouts', { sessions: sessions.filter((s) => batch.includes(s.id)), routines });
      set({
        pending: get().pending.filter((id) => !batch.includes(id)),
        // Still pending if a routine changed while this was in flight.
        routinesPending: get().routines !== routines,
      });
    }
    while (get().foodPending.length || get().customFoodsPending || get().mealsPending) {
      const { food, foodPending, customFoods, savedMeals } = get();
      const batch = foodPending.slice(0, BATCH);
      await call('/api/food', { days: batch.map((day) => ({ day, entries: food[day] ?? [] })), foods: customFoods, meals: savedMeals });
      set({
        // A day edited while this was in flight has a new list, so it stays pending.
        foodPending: get().foodPending.filter((day) => !batch.includes(day) || get().food[day] !== food[day]),
        customFoodsPending: get().customFoods !== customFoods,
        mealsPending: get().savedMeals !== savedMeals,
      });
    }
    return true;
  } catch {
    return false;
  }
}

/** Downloads the account's data and merges it with what is already here. */
export async function pull(): Promise<void> {
  const [remote, eaten, { profile: saved }, unfinished] = await Promise.all([
    call<{ sessions: Session[]; routines: Routine[] }>('/api/workouts'),
    call<Eaten>('/api/food'),
    call<{ profile: (Profile & { foodGoals: Macros }) | null }>('/api/profile'),
    call<{ sets: SetRow[] }>('/api/sets'),
  ]);
  if (saved && !get().profile.ready) {
    const { foodGoals, ...profile } = saved;
    set({ profile: { ...get().profile, ...profile }, foodGoals, profilePending: false });
  }
  const { sessions, routines } = get();
  const stored = new Set(remote.sessions.map((s) => s.id));
  const have = new Set(sessions.map((s) => s.id));
  const fetched = remote.sessions.filter((s) => !have.has(s.id));
  const old = fetched.filter(needsCount).map((s) => s.id);
  const added = fetched.map((s) => (needsCount(s) ? countKcal(s) : s));
  const haveRoutine = new Set(routines.map((r) => r.id));
  set({
    needsPull: false,
    sessions: [...sessions, ...added].sort((a, b) => b.startedAt - a.startedAt),
    routines: [...routines, ...remote.routines.filter((r) => !haveRoutine.has(r.id))],
    // Whatever was only on this phone now belongs to that backup too.
    pending: [...sessions.filter((s) => !stored.has(s.id)).map((s) => s.id), ...old],
    routinesPending: routines.length > 0,
  });
  mergeFood(eaten);
  // A workout started on another phone, or before the app was reinstalled.
  resumeFrom(unfinished.sets);
}

type Eaten = { days: { day: string; entries: FoodEntry[] }[]; foods: Food[]; /** Null until this account first saves its meals. */ meals: SavedMeal[] | null };
function mergeFood({ days, foods, meals }: Eaten) {
  const { food, customFoods, savedMeals } = get();
  const kept = new Set(meals?.map((m) => m.id));
  const merged = { ...food };
  for (const { day, entries } of days) {
    const have = new Set(entries.map((e) => e.id));
    merged[day] = [...entries, ...(food[day] ?? []).filter((e) => !have.has(e.id))];
  }
  const names = new Set(customFoods.map((f) => f.name));
  set({
    food: merged, customFoods: [...customFoods, ...foods.filter((f) => !names.has(f.name))],
    foodPending: Object.keys(food), customFoodsPending: customFoods.length > 0,
    savedMeals: meals ? [...savedMeals.filter((m) => !kept.has(m.id) && !m.id.startsWith('starter-')), ...meals] : savedMeals,
  });
}

const describe = (exercises: ExerciseLog[], w: Weight) =>
  exercises.slice(0, 20).map((e) => ({
    name: e.name,
    target: e.target.seconds ? `${e.target.sets} sets of ${duration(e.target.seconds)}` : `${e.target.sets} sets of ${e.target.reps} reps`,
    done: e.sets.map((s) => describeSet(s, w.show)),
  }));
const digest = (s: Session, w: Weight) => ({
  minutes: Math.round(s.seconds / 60), effortOutOf10: s.effort, sets: setCount(s.exercises),
  totalLifted: w.show(volumeKg(s.exercises)), averageWeight: w.show(averageKg(s.exercises)), exercises: describe(s.exercises, w),
});

const inFlight = new Map<string, Promise<void>>();

/** Fetches the written note once per session and keeps it on the phone. */
export function fetchNote(s: Session, a: Assessment): Promise<void> {
  if (get().notes[s.id]) return Promise.resolve();
  const running = inFlight.get(s.id);
  if (running) return running;
  const previous = previousOf(s, get().sessions);
  const w = weightIn(get().profile.units);
  const now = digest(s, w);
  const request = call<CoachNote>('/api/coach', {
      workout: {
        title: s.title, goal: a.goal, category: s.category, plannedMinutes: s.plannedMinutes, ...now,
        // What the app itself concluded. A small language model gets these wrong when it has to work them out.
        exercises: now.exercises.map((e, i) => {
          const log = s.exercises[i];
          const kg = Math.max(0, ...log.sets.map((x) => x.parts[0].kg));
          const same = kg ? `Stay at ${w.show(kg)}` : log.target.kg ? 'Use your usual weight' : 'Same again';
          return { ...e, result: outcome(log), nextTime: `${e.target}. ${describeNext(log, w) ?? same}.` };
        }),
        verdict: a.verdict, score: a.score, mainIssues: a.improvements, previousSession: previous ? digest(previous, w) : null,
      },
  })
    .then((note) => set({ notes: { ...get().notes, [s.id]: note } }))
    .finally(() => inFlight.delete(s.id));
  inFlight.set(s.id, request);
  return request;
}
