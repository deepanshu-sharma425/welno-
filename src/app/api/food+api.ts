import { db } from '@/server/db';
import { fail, ownerFrom, readJson } from '@/server/request';

type Day = { day: string; entries: unknown[] };
const isDay = (d: unknown): d is Day => {
  const { day, entries } = (d ?? {}) as Record<string, unknown>;
  return typeof day === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(day) && Array.isArray(entries) && entries.length <= 200;
};

export async function GET(request: Request) {
  const owner = await ownerFrom(request);
  if (!owner) return fail(401, 'Not logged in');
  const [days, foods, meals] = (await Promise.all([
    db()`select to_char(day, 'YYYY-MM-DD') as day, data as entries from food_days where device = ${owner} order by day desc limit 400`,
    db()`select data from custom_foods where device = ${owner}`,
    db()`select data from saved_meals where device = ${owner}`,
  ])) as [Day[], { data: unknown[] }[], { data: unknown[] }[]];
  return Response.json({ days, foods: foods[0]?.data ?? [], meals: meals[0]?.data ?? null });
}

export async function POST(request: Request) {
  const owner = await ownerFrom(request);
  if (!owner) return fail(401, 'Not logged in');
  const body = (await readJson(request, 500_000)) as { days?: unknown; foods?: unknown; meals?: unknown } | null | undefined;
  const { days, foods, meals } = body ?? {};
  if (!Array.isArray(days) || days.length > 20 || !days.every(isDay)) return fail(400, 'Invalid days');
  if (new Set(days.map((d) => d.day)).size !== days.length) return fail(400, 'Duplicate days');
  if (!Array.isArray(foods) || foods.length > 500) return fail(400, 'Invalid foods');
  // Optional, so that phones with an older version of the app can still save.
  if (meals !== undefined && (!Array.isArray(meals) || meals.length > 200)) return fail(400, 'Invalid meals');
  await Promise.all([
    db()`insert into custom_foods (device, data) values (${owner}, ${JSON.stringify(foods)}::jsonb)
      on conflict (device) do update set data = excluded.data`,
    meals !== undefined && db()`insert into saved_meals (device, data) values (${owner}, ${JSON.stringify(meals)}::jsonb)
      on conflict (device) do update set data = excluded.data`,
    days.length > 0 && db()`
      insert into food_days (device, day, data)
      select ${owner}, (d->>'day')::date, d->'entries' from jsonb_array_elements(${JSON.stringify(days)}::jsonb) d
      on conflict (device, day) do update set data = excluded.data`,
  ]);
  return Response.json({ saved: days.length });
}
