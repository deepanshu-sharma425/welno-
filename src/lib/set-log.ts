// Every logged set as its own row, saved the moment it is logged and sent when there is a connection.
// Pure: the database is passed in, so the same SQL is tested in Node.
import type { SetEntry } from './training.ts';

export type SetRow = {
  id: string; workoutId: string; title: string; startedAt: number; exercise: string; setNo: number; partNo: number;
  reps: number; kg: number; seconds: number;
  /** Only on this phone: the server's copy of a set leaves these out, and the finished workout has them. */
  km?: number; incline?: number;
  /** Grows with every change. The server keeps whichever version of a set is newest. */
  changedAt: number;
  /** 1 when the set was undone. Kept so that the undo reaches the server too. */
  deleted: 0 | 1;
};
export type Workout = { id: string; title: string; startedAt: number };
export type SetLog = {
  /** Makes the saved rows of one exercise match its sets. */
  save(workout: Workout, exercise: string, sets: SetEntry[], now: number): void;
  /** Marks a whole workout as thrown away. */
  discard(workoutId: string, now: number): void;
  /** Every row of a workout, undone ones included. */
  rows(workoutId: string): SetRow[];
  pending(limit: number): SetRow[];
  waiting(): number;
  /** Marks rows as sent, unless they changed while they were on their way. */
  sent(rows: SetRow[]): void;
  clear(): void;
};

const idOf = (workoutId: string, exercise: string, setNo: number, partNo: number) => `${workoutId}/${exercise}/${setNo}/${partNo}`;

/** The rows that must change for `existing` to match `sets`. */
function changes(existing: SetRow[], workout: Workout, exercise: string, sets: SetEntry[], now: number): SetRow[] {
  const old = new Map(existing.map((r) => [r.id, r]));
  const wanted = sets.flatMap((s, i) => s.parts.map((p, j) => ({ id: idOf(workout.id, exercise, i + 1, j + 1), setNo: i + 1, partNo: j + 1, ...p })));
  const out: SetRow[] = [];
  for (const { id, setNo, partNo, reps, kg, seconds, km = 0, incline = 0 } of wanted) {
    const was = old.get(id);
    old.delete(id);
    if (was && !was.deleted && was.reps === reps && was.kg === kg && was.seconds === seconds && (was.km ?? 0) === km && (was.incline ?? 0) === incline) continue;
    out.push({
      id, workoutId: workout.id, title: workout.title, startedAt: workout.startedAt, exercise, setNo, partNo, reps, kg, seconds, km, incline,
      changedAt: Math.max(now, (was?.changedAt ?? 0) + 1), deleted: 0,
    });
  }
  for (const was of old.values()) if (!was.deleted) out.push({ ...was, changedAt: Math.max(now, was.changedAt + 1), deleted: 1 });
  return out;
}

/** The parts of expo-sqlite's database this needs. */
export type Database = {
  execSync(sql: string): void;
  runSync(sql: string, params: (string | number)[]): unknown;
  getAllSync<T>(sql: string, params: (string | number)[]): T[];
  withTransactionSync(work: () => void): void;
};

const COLUMNS = `id, workout_id as workoutId, title, started_at as startedAt, exercise, set_no as setNo, part_no as partNo,
  reps, kg, seconds, km, incline, changed_at as changedAt, deleted`;

export function sqliteSetLog(db: Database): SetLog {
  db.execSync(`
    pragma journal_mode = WAL;
    create table if not exists sets (
      id text primary key, workout_id text not null, title text not null, started_at integer not null,
      exercise text not null, set_no integer not null, part_no integer not null,
      reps integer not null, kg real not null, seconds integer not null,
      km real not null default 0, incline real not null default 0,
      changed_at integer not null, deleted integer not null default 0, sent integer not null default 0
    );
    create index if not exists sets_unsent on sets (changed_at) where sent = 0;
    create index if not exists sets_workout on sets (workout_id, exercise);`);
  // Phones that had the app before walks and runs could have a speed.
  const has = new Set(db.getAllSync<{ name: string }>('select name from pragma_table_info(?)', ['sets']).map((c) => c.name));
  for (const column of ['km', 'incline']) if (!has.has(column)) db.execSync(`alter table sets add column ${column} real not null default 0`);
  const put = (r: SetRow) => db.runSync(
    `insert into sets (id, workout_id, title, started_at, exercise, set_no, part_no, reps, kg, seconds, km, incline, changed_at, deleted, sent)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
     on conflict (id) do update set reps = excluded.reps, kg = excluded.kg, seconds = excluded.seconds, km = excluded.km, incline = excluded.incline,
       changed_at = excluded.changed_at, deleted = excluded.deleted, sent = 0`,
    [r.id, r.workoutId, r.title, r.startedAt, r.exercise, r.setNo, r.partNo, r.reps, r.kg, r.seconds, r.km ?? 0, r.incline ?? 0, r.changedAt, r.deleted]);
  return {
    save(workout, exercise, sets, now) {
      const existing = db.getAllSync<SetRow>(`select ${COLUMNS} from sets where workout_id = ? and exercise = ?`, [workout.id, exercise]);
      const rows = changes(existing, workout, exercise, sets, now);
      // All or nothing, so a crash can't leave half a drop set.
      if (rows.length) db.withTransactionSync(() => rows.forEach(put));
    },
    discard: (workoutId, now) => void db.runSync(
      'update sets set deleted = 1, sent = 0, changed_at = max(?, changed_at + 1) where workout_id = ? and deleted = 0', [now, workoutId]),
    rows: (workoutId) => db.getAllSync<SetRow>(`select ${COLUMNS} from sets where workout_id = ?`, [workoutId]),
    pending: (limit) => db.getAllSync<SetRow>(`select ${COLUMNS} from sets where sent = 0 order by changed_at limit ?`, [limit]),
    waiting: () => db.getAllSync<{ n: number }>('select count(*) as n from sets where sent = 0', [])[0].n,
    sent: (rows) => db.withTransactionSync(() => rows.forEach((r) => db.runSync('update sets set sent = 1 where id = ? and changed_at = ?', [r.id, r.changedAt]))),
    clear: () => db.execSync('delete from sets'),
  };
}

/** The same log in browser storage, for the web version. Sent rows of older workouts are dropped to keep it small. */
export function webSetLog(storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, key = 'fitness.sets'): SetLog {
  type Saved = SetRow & { sent: boolean };
  let rows: Saved[] = [];
  try {
    rows = JSON.parse(storage.getItem(key) ?? '[]') as Saved[];
  } catch {
    // Unreadable data can't be sent anyway.
  }
  const write = () => storage.setItem(key, JSON.stringify(rows));
  const plain = ({ sent: _, ...r }: Saved): SetRow => r;
  const put = (list: SetRow[]) => {
    const ids = new Set(list.map((r) => r.id));
    rows = [...rows.filter((r) => !ids.has(r.id)), ...list.map((r) => ({ ...r, sent: false }))];
    write();
  };
  return {
    save(workout, exercise, sets, now) {
      const list = changes(rows.filter((r) => r.workoutId === workout.id && r.exercise === exercise).map(plain), workout, exercise, sets, now);
      if (list.length) put(list);
    },
    discard(workoutId, now) {
      put(rows.filter((r) => r.workoutId === workoutId && !r.deleted).map((r) => ({ ...plain(r), deleted: 1, changedAt: Math.max(now, r.changedAt + 1) })));
    },
    rows: (workoutId) => rows.filter((r) => r.workoutId === workoutId).map(plain),
    pending: (limit) => rows.filter((r) => !r.sent).sort((a, b) => a.changedAt - b.changedAt).slice(0, limit).map(plain),
    waiting: () => rows.filter((r) => !r.sent).length,
    sent(list) {
      const versions = new Map(list.map((r) => [r.id, r.changedAt]));
      const newest = rows.reduce((t, r) => Math.max(t, r.startedAt), 0);
      rows = rows.map((r) => (versions.get(r.id) === r.changedAt ? { ...r, sent: true } : r)).filter((r) => !r.sent || r.startedAt === newest);
      write();
    },
    clear() {
      rows = [];
      storage.removeItem(key);
    },
  };
}

/** Puts rows back into sets, keyed by exercise and leaving out undone ones. */
export function setsFrom(rows: SetRow[]): Map<string, SetEntry[]> {
  const out = new Map<string, SetEntry[]>();
  for (const r of rows.filter((x) => !x.deleted).sort((a, b) => a.setNo - b.setNo || a.partNo - b.partNo)) {
    const sets = out.get(r.exercise) ?? [];
    out.set(r.exercise, sets);
    const part = { reps: r.reps, kg: r.kg, seconds: r.seconds, ...(r.km && { km: r.km }), ...(r.incline && { incline: r.incline }) };
    if (r.partNo === 1) sets.push({ parts: [part] });
    else sets.at(-1)?.parts.push(part);
  }
  return out;
}
