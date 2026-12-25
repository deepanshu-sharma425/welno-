// A notification when a rest ends while the phone is locked or another app is open.
/* eslint-disable import/namespace -- the rule can't see the enums this package exports from its compiled files */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const ID = 'rest-over';
const CHANNEL = 'rest';
const quiet = () => {};

let timerOnScreen = false;
/** While the timer is on screen it speaks for itself, so the notification stays away. */
export const setTimerOnScreen = (on: boolean) => {
  timerOnScreen = on;
};
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: !timerOnScreen, shouldShowList: false, shouldPlaySound: !timerOnScreen, shouldSetBadge: false }),
});

export type AlertAccess = 'on' | 'off' | /** Notifications work, but Android may deliver them minutes late. */ 'late' | 'blocked';

export async function alertAccess(): Promise<AlertAccess> {
  const { granted, canAskAgain, ios } = await Notifications.getPermissionsAsync();
  const allowed = granted || ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (!allowed) return canAskAgain ? 'off' : 'blocked';
  if (Platform.OS !== 'android') return 'on';
  return (await Notifications.getExactAlarmPermissionsAsync()).granted ? 'on' : 'late';
}

/** Asks for whichever permission is missing next. */
export async function allowAlerts(): Promise<AlertAccess> {
  const access = await alertAccess();
  if (access === 'off') {
    // Android only shows its question once a channel exists.
    await prepare();
    await Notifications.requestPermissionsAsync();
  } else if (access === 'late') await Notifications.requestExactAlarmPermissionsAsync();
  return alertAccess();
}

const prepare = async () => {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Rest timer', importance: Notifications.AndroidImportance.HIGH, vibrationPattern: [0, 300, 150, 300],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
};

let queue = Promise.resolve();
let due = 0;
/** Sets the alert for the current rest, replacing the last one. Null cancels it. */
export function setRestAlert(until: number | null, upNext?: string) {
  // The rest ended by itself, so its alert is already going off.
  if (until === null && Date.now() >= due) return;
  due = until ?? 0;
  // One at a time, so a quick Skip can't be overtaken by the alert it was meant to cancel.
  queue = queue.then(async () => {
    await Notifications.cancelScheduledNotificationAsync(ID);
    if (until === null || until - Date.now() < 1000) return;
    await Notifications.dismissNotificationAsync(ID);
    const access = await alertAccess();
    if (access === 'off' || access === 'blocked') return;
    await prepare();
    await Notifications.scheduleNotificationAsync({
      identifier: ID,
      content: { title: 'Rest is over', body: upNext ?? 'Time for your next set', sound: true },
      // Goes off on time even when the phone is saving power.
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: until, channelId: CHANNEL, delivery: 'alarmClock' },
    });
  }).catch(quiet);
}
