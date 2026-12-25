import type { SetRow } from '@/lib/set-log';
import { db } from '@/server/db';
import { fail, ownerFrom, readJson } from '@/server/request';

const whole = (n: unknown, max: number) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= max;
const text = (s: unknown, max: number) => typeof s === 'string' && s.length > 0 && s.length <= max;
const isRow = (row: unknown): row is SetRow => {
  const r = (row ?? {}) as Record<string, unknown>;
  return text(r.id, 200) && text(r.workoutId, 40) && text(r.title, 300) && text(r.exercise, 120) && whole(r.startedAt, 4e12)
    && whole(r.setNo, 200) && whole(r.partNo, 50) && whole(r.reps, 10_000) && whole(r.seconds, 86_400)
    && typeof r.kg === 'number' && r.kg >= 0 && r.kg <= 2000 && whole(r.changedAt, 4e12) && (r.deleted === 0 || r.deleted === 1);
};

/** The sets of a workout that was started lately and never finished, so another phone can pick it up. */
export async function GET(request: Request) {
  const owner = await ownerFrom(request);
  if (!owner) return fail(401, 'Not logged in');
  const sets = await db()`
    select id, workout_id as "workoutId", title, (extract(epoch from started_at) * 1000)::float8 as "startedAt", exercise,
      set_no as "setNo", part_no as "partNo", reps, kg, seconds, changed_at::float8 as "changedAt", 0 as deleted
    from sets where device = ${owner} and not deleted and workout_id = (
      select s.workout_id from sets s
      where s.device = ${owner} and not s.deleted and s.started_at > now() - interval '12 hours'
        and not exists (select 1 from workouts w where w.device = s.device and w.id = s.workout_id)
      order by s.started_at desc limit 1)
    order by changed_at`;
  return Response.json({ sets });
}

/** Saves sets one row each. Sending the same rows twice is harmless, and an older version never replaces a newer one. */
export async function POST(request: Request) {
  const owner = await ownerFrom(request);
  if (!owner) return fail(401, 'Not logged in');
  const body = (await readJson(request, 200_000)) as { sets?: unknown } | null | undefined;
  const sets = body?.sets;
  if (!Array.isArray(sets) || sets.length === 0 || sets.length > 100 || !sets.every(isRow)) return fail(400, 'Invalid sets');
  if (new Set(sets.map((s) => s.id)).size !== sets.length) return fail(400, 'Duplicate sets');
  await db()`
    insert into sets (device, id, workout_id, title, started_at, exercise, set_no, part_no, reps, kg, seconds, changed_at, deleted)
    select ${owner}, r->>'id', r->>'workoutId', r->>'title', to_timestamp((r->>'startedAt')::float8 / 1000), r->>'exercise',
      (r->>'setNo')::int, (r->>'partNo')::int, (r->>'reps')::int, (r->>'kg')::real, (r->>'seconds')::int, (r->>'changedAt')::bigint, r->>'deleted' = '1'
    from jsonb_array_elements(${JSON.stringify(sets)}::jsonb) r
    on conflict (device, id) do update set reps = excluded.reps, kg = excluded.kg, seconds = excluded.seconds,
      changed_at = excluded.changed_at, deleted = excluded.deleted
    where sets.changed_at < excluded.changed_at`;
  return Response.json({ saved: sets.length });
}
