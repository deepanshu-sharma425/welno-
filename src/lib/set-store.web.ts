import { webSetLog } from './set-log';

const nowhere = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
/** Browsers would need extra WebAssembly setup for SQLite, so the web version keeps the same rows in local storage. */
export const setLog = webSetLog(typeof localStorage === 'undefined' ? nowhere : localStorage);
