import { openDatabaseSync } from 'expo-sqlite';
import { sqliteSetLog } from './set-log';

/** Logged sets, in a SQLite table on the phone. */
export const setLog = sqliteSetLog(openDatabaseSync('sets.db'));
