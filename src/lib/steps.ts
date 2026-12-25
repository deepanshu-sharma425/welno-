import { isRunningInExpoGo } from 'expo';
import { useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { dayKey, lastDays } from './training';

type Status =
  | 'checking'
  | 'unsupported' // not Android, or running in Expo Go
  | 'install' // Health Connect is missing or out of date
  | 'disconnected'
  | 'blocked' // permission was refused, so Android may not ask again
  | 'connected'
  | 'error';
type Steps = { status: Status; days: Record<string, number> };

const supported = Platform.OS === 'android' && !isRunningInExpoGo();
// Loaded only where the native module exists.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const health = () => require('react-native-health-connect') as typeof import('react-native-health-connect');
const permission = [{ accessType: 'read', recordType: 'Steps' }] as const;

let state: Steps = { status: supported ? 'checking' : 'unsupported', days: {} };
const initial = state;
const listeners = new Set<() => void>();
const update = (next: Partial<Steps>) => {
  state = { ...state, ...next };
  listeners.forEach((fn) => fn());
};

export const useSteps = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => void listeners.delete(fn);
    },
    () => state,
    () => initial,
  );

async function read() {
  const now = new Date();
  // Totals come from Health Connect, which removes duplicates when several apps count the same steps.
  const entries = await Promise.all(
    lastDays(7, now).map(async (start) => {
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1);
      const total = await health().aggregateRecord({
        recordType: 'Steps',
        timeRangeFilter: {
          operator: 'between', startTime: start.toISOString(), endTime: (end < now ? end : now).toISOString(),
        },
      });
      return [dayKey(start), total.COUNT_TOTAL ?? 0] as const;
    }),
  );
  update({ status: 'connected', days: Object.fromEntries(entries) });
}

async function ready(): Promise<boolean> {
  const hc = health();
  if ((await hc.getSdkStatus()) !== hc.SdkAvailabilityStatus.SDK_AVAILABLE || !(await hc.initialize())) {
    update({ status: 'install' });
    return false;
  }
  return true;
}

const granted = (list: { recordType: string }[]) => list.some((p) => p.recordType === 'Steps');

/** Reads steps if already allowed. Never shows a prompt. */
export async function refreshSteps() {
  if (!supported) return;
  try {
    if (!(await ready())) return;
    if (granted((await health().getGrantedPermissions()) as { recordType: string }[])) await read();
    else if (state.status !== 'blocked') update({ status: 'disconnected', days: {} });
  } catch (error) {
    console.warn('Could not read steps', error);
    update({ status: 'error' });
  }
}

/** The one action that moves the current status forward. */
export async function connectSteps() {
  if (!supported) return;
  try {
    if (state.status === 'install') {
      await Linking.openURL('https://play.google.com/store/apps/details?id=com.google.android.apps.healthdata');
      return;
    }
    if (!(await ready())) return;
    if (state.status === 'blocked') {
      health().openHealthConnectSettings();
      return;
    }
    const result = await health().requestPermission([...permission]);
    if (granted(result as { recordType: string }[])) await read();
    else update({ status: 'blocked' });
  } catch (error) {
    console.warn('Could not connect steps', error);
    update({ status: 'error' });
  }
}
