/// <reference types="node" />
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { nextStep, outcome, suggestPart } from '../src/lib/progression.ts';
import { bestsOf, lastTime, maxHistory, recordsBySet, sessionRecords } from '../src/lib/records.ts';
import { setsFrom, sqliteSetLog, webSetLog, type Database, type SetLog } from '../src/lib/set-log.ts';
import type { ExerciseLog, Part, Session, SetEntry } from '../src/lib/training.ts';

const DAY = 86_400_000;
const now = new Date(2026, 5, 18, 18).getTime(); // a Thursday
const p = (reps: number, kg = 0, seconds = 0): Part => ({ reps, kg, seconds });
const set = (...parts: Part[]): SetEntry => ({ parts });
const log = (sets: SetEntry[], target: Partial<ExerciseLog['target']> = {}, name = 'Bench'): ExerciseLog => ({
  name, kind: 'reps', primary: ['chest'], secondary: ['triceps'], target: { sets: 3, reps: 10, kg: 40, seconds: 0, ...target }, sets,
});
const session = (daysAgo: number, ...exercises: ExerciseLog[]): Session => ({
  id: `d${daysAgo}`, planId: 'push', title: 'Push', category: 'Strength', plannedMinutes: 40, startedAt: now - daysAgo * DAY,
  seconds: 2400, effort: 7, kcal: 200, exercises,
});

test('Thursday shows what was lifted on Monday', () => {
  const history = [session(1, log([])), session(3, log([set(p(10, 40)), set(p(8, 40))])), session(7, log([set(p(10, 37.5))]))];
  const last = lastTime('Bench', history)!;
  assert.equal(last.at, now - 3 * DAY, 'the skipped one in between is ignored');
  assert.deepEqual(last.log.sets[1].parts[0], p(8, 40));
  assert.equal(lastTime('Squat', history), null);
});

test('every planned set at the full reps earns 2.5 kg', () => {
  assert.deepEqual(nextStep(log([set(p(10, 40)), set(p(10, 40)), set(p(11, 40))])), { kind: 'weight', by: 2.5 });
  assert.equal(nextStep(log([set(p(10, 40)), set(p(10, 40)), set(p(9, 40))])), null, 'one short set');
  assert.equal(nextStep(log([set(p(12, 40)), set(p(12, 40))])), null, 'a set was skipped');
  assert.equal(nextStep(log([set(p(9, 40), p(8, 30)), set(p(10, 40)), set(p(10, 40))])), null, 'drops don’t make up for missed reps');
  assert.deepEqual(nextStep(log([set(p(10)), set(p(10)), set(p(10))])), { kind: 'reps', by: 1 });
  assert.deepEqual(nextStep(log([set(p(0, 0, 45)), set(p(0, 0, 45))], { sets: 2, reps: 0, seconds: 45 })), { kind: 'time', by: 15 });
});

test('says in words how an exercise went against its plan', () => {
  assert.equal(outcome(log([set(p(10, 40)), set(p(11, 40)), set(p(10, 40))])), 'reached the target on every set');
  assert.equal(outcome(log([set(p(10, 40)), set(p(9, 40)), set(p(8, 40))])), 'set 2 was 1 rep short, set 3 was 2 reps short');
  assert.equal(outcome(log([set(p(10, 40))])), 'only 1 of 3 sets done');
  assert.equal(outcome(log([set(p(0, 0, 40)), set(p(0, 0, 45))], { sets: 2, reps: 0, seconds: 45 })), 'set 1 was 5 seconds short');
  assert.equal(outcome(log([])), 'skipped');
});

test('suggestions follow last time, set by set', () => {
  const target = p(10, 30);
  assert.deepEqual(suggestPart(0, target, null), target);
  const earned = log([set(p(10, 40)), set(p(10, 40)), set(p(10, 42.5))]);
  assert.deepEqual([0, 2, 5].map((i) => suggestPart(i, target, earned).kg), [42.5, 45, 45]);
  const missed = log([set(p(10, 40)), set(p(7, 40)), set(p(6, 40))]);
  assert.deepEqual(suggestPart(1, target, missed), p(10, 40));
  assert.deepEqual(suggestPart(0, target, earned, (kg) => kg + 2.268).kg, 42.268, 'pounds use their own step');
  // Going from sets of 5 to sets of 15 needs a lighter bar.
  const heavy = log([set(p(5, 100)), set(p(5, 100)), set(p(5, 100))], { reps: 5 });
  assert.deepEqual(suggestPart(0, p(15, 40), heavy), p(15, 77.5));
  assert.equal(suggestPart(0, p(0, 0, 45), log([set(p(0, 0, 60))], { sets: 1, reps: 0, seconds: 45 })).seconds, 75);
});

test('records need an earlier workout to beat', () => {
  const earlier = bestsOf('Bench', [log([set(p(8, 40)), set(p(10, 35))])]);
  const kinds = (sets: SetEntry[], before = earlier) => recordsBySet(sets, before).map((r) => r?.kind ?? null);
  assert.deepEqual(kinds([set(p(8, 40)), set(p(8, 42.5)), set(p(8, 42.5)), set(p(9, 42.5))]), [null, 'Heaviest set', null, 'Best estimated max']);
  assert.deepEqual(kinds([set(p(8, 40)), set(p(8, 60))], null), [null, null], 'a first try sets the mark');
  assert.deepEqual(kinds([set(p(13)), set(p(12))], bestsOf('Bench', [log([set(p(12))])])), ['Most reps', null]);
  assert.deepEqual(kinds([set(p(0, 0, 60))], bestsOf('Bench', [log([set(p(0, 0, 45))])])), ['Longest hold']);
  assert.deepEqual(kinds([set(p(30, 20))]), [null], 'light and long isn’t stronger');
});

test('a workout lists the best record for each exercise', () => {
  const before = session(3, log([set(p(8, 40))]));
  const today = session(0, log([set(p(8, 42.5)), set(p(8, 45))]), log([set(p(8, 20))], {}, 'Curl'));
  assert.deepEqual(sessionRecords(today, [today, before]), [{ name: 'Bench', kind: 'Heaviest set', part: p(8, 45) }]);
  assert.deepEqual(sessionRecords(before, [today, before]), [], 'later workouts don’t count');
  const maxes = maxHistory('Bench', [today, before]);
  assert.deepEqual(maxes.map((m) => Math.round(m.max * 10) / 10), [50.7, 57]);
});

function sqlite(before = ''): SetLog {
  const db = new DatabaseSync(':memory:');
  if (before) db.exec(before);
  const api: Database = {
    execSync: (sql) => db.exec(sql),
    runSync: (sql, params) => db.prepare(sql).run(...params),
    getAllSync: <T,>(sql: string, params: (string | number)[]) => db.prepare(sql).all(...params).map((r) => ({ ...r })) as T[],
    withTransactionSync(work) {
      db.exec('begin');
      work();
      db.exec('commit');
    },
  };
  return sqliteSetLog(api);
}
function web(): SetLog {
  const kept = new Map<string, string>();
  return webSetLog({ getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) });
}

const push = { id: 'w1', title: 'Push', startedAt: now };
for (const [kind, open] of [['SQLite', () => sqlite()], ['browser', web]] as const) {
  describe(`${kind} set log`, () => {
    test('saves each set and gives it back, drops included', () => {
      const s = open();
      const sets = [set(p(8, 40)), set(p(8, 40), p(8, 32.5))];
      s.save(push, 'Bench', sets.slice(0, 1), 1);
      s.save(push, 'Bench', sets, 2);
      assert.equal(s.waiting(), 3);
      assert.deepEqual(setsFrom(s.rows('w1')).get('Bench'), sets);
      assert.deepEqual(s.rows('other'), []);
    });

    test('keeps the speed and slope of a run', () => {
      const s = open();
      const run = [set({ ...p(0, 0, 1800), km: 4.5, incline: 2 }), set(p(0, 0, 600))];
      s.save(push, 'Running, Treadmill', run, 1);
      assert.deepEqual(setsFrom(s.rows('w1')).get('Running, Treadmill'), run);
      s.sent(s.pending(100));
      s.save(push, 'Running, Treadmill', [set({ ...p(0, 0, 1800), km: 5, incline: 2 }), run[1]], 2);
      assert.equal(s.waiting(), 1, 'a new speed is a change');
    });

    test('sends only what is new, and nothing twice', () => {
      const s = open();
      s.save(push, 'Bench', [set(p(8, 40))], 1);
      s.sent(s.pending(100));
      assert.equal(s.waiting(), 0);
      s.save(push, 'Bench', [set(p(8, 40)), set(p(7, 40))], 2);
      assert.deepEqual(s.pending(100).map((r) => r.id), ['w1/Bench/2/1']);
      s.save(push, 'Bench', [set(p(8, 40)), set(p(7, 40))], 3);
      assert.equal(s.waiting(), 1, 'saving the same thing again changes nothing');
    });

    test('a set changed while it was being sent is sent again', () => {
      const s = open();
      s.save(push, 'Bench', [set(p(8, 40))], 5);
      const onTheWay = s.pending(100);
      s.save(push, 'Bench', [], 5); // Undone within the same millisecond.
      s.save(push, 'Bench', [set(p(6, 40))], 5);
      s.sent(onTheWay);
      const [row] = s.pending(100);
      assert.equal(row.reps, 6);
      assert.ok(row.changedAt > onTheWay[0].changedAt, 'the server can tell which is newer');
    });

    test('undo and discard reach the server as deletions', () => {
      const s = open();
      s.save(push, 'Bench', [set(p(8, 40)), set(p(8, 40))], 1);
      s.save({ ...push, id: 'w2' }, 'Bench', [set(p(5, 50))], 1);
      s.sent(s.pending(100));
      s.save(push, 'Bench', [set(p(8, 40))], 2);
      assert.deepEqual(s.pending(100).map((r) => [r.id, r.deleted]), [['w1/Bench/2/1', 1]]);
      s.discard('w1', 3);
      assert.equal(setsFrom(s.rows('w1')).size, 0);
      assert.equal(s.waiting(), 2);
      assert.equal(setsFrom(s.rows('w2')).size, 1, 'other workouts are left alone');
      s.clear();
      assert.equal(s.waiting(), 0);
    });

    test('hands over long backlogs in batches, oldest first', () => {
      const s = open();
      for (let i = 1; i <= 5; i++) s.save({ ...push, id: `w${i}` }, 'Bench', [set(p(i, 40))], i);
      const first = s.pending(2);
      assert.deepEqual(first.map((r) => r.reps), [1, 2]);
      s.sent(first);
      assert.deepEqual(s.pending(2).map((r) => r.reps), [3, 4]);
    });
  });
}

test('a set log from an older version of the app is kept and extended', () => {
  const s = sqlite(`
    create table sets (
      id text primary key, workout_id text not null, title text not null, started_at integer not null,
      exercise text not null, set_no integer not null, part_no integer not null,
      reps integer not null, kg real not null, seconds integer not null,
      changed_at integer not null, deleted integer not null default 0, sent integer not null default 0
    );
    insert into sets values ('w1/Bench/1/1', 'w1', 'Push', 1, 'Bench', 1, 1, 8, 40, 0, 5, 0, 0);`);
  assert.deepEqual(setsFrom(s.rows('w1')).get('Bench'), [set(p(8, 40))]);
  s.save(push, 'Walking, Outdoor', [set({ ...p(0, 0, 600), km: 1 })], 6);
  assert.deepEqual(setsFrom(s.rows('w1')).get('Walking, Outdoor'), [set({ ...p(0, 0, 600), km: 1 })]);
});
