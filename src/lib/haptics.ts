import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';
import { get } from './store';

const { AndroidHaptics, ImpactFeedbackStyle: Impact, NotificationFeedbackType: Notice } = Haptics;
const quiet = () => {};
const enabled = () => Platform.OS !== 'web' && get().look.haptics;
const android = Platform.OS === 'android';
const version = android ? Number(Platform.Version) : 0;

/** Each effect on both platforms. The finer ones only exist on newer versions of Android, and asking an older one for them does nothing at all. */
const effects = {
  tick: [version >= 34 ? AndroidHaptics.Segment_Frequent_Tick : AndroidHaptics.Clock_Tick, () => Haptics.selectionAsync()],
  notch: [version >= 34 ? AndroidHaptics.Segment_Tick : AndroidHaptics.Context_Click, () => Haptics.impactAsync(Impact.Light)],
  tap: [AndroidHaptics.Clock_Tick, () => Haptics.selectionAsync()],
  press: [AndroidHaptics.Virtual_Key, () => Haptics.impactAsync(Impact.Soft)],
  bump: [AndroidHaptics.Context_Click, () => Haptics.impactAsync(Impact.Medium)],
  remove: [AndroidHaptics.Long_Press, () => Haptics.impactAsync(Impact.Rigid)],
  success: [version >= 30 ? AndroidHaptics.Confirm : AndroidHaptics.Context_Click, () => Haptics.notificationAsync(Notice.Success)],
  error: [version >= 30 ? AndroidHaptics.Reject : AndroidHaptics.Long_Press, () => Haptics.notificationAsync(Notice.Error)],
} as const;
type Effect = keyof typeof effects;

function play(effect: Effect) {
  const [onAndroid, onApple] = effects[effect];
  (android ? Haptics.performAndroidHapticsAsync(onAndroid) : onApple()).catch(quiet);
}

const strength: Effect[] = ['tick', 'notch', 'tap', 'press', 'bump', 'remove', 'success', 'error'];
let waiting: Effect | null = null;
/** One touch gives one effect. When a button and what it does both ask, only the strongest plays, a moment later. */
function ask(effect: Effect) {
  if (!enabled()) return;
  if (waiting === null) {
    void Promise.resolve().then(() => {
      // Checked again, so the tap that turns haptics off is already silent.
      if (waiting && enabled()) play(waiting);
      waiting = null;
    });
  }
  if (waiting === null || strength.indexOf(effect) > strength.indexOf(waiting)) waiting = effect;
}

let last = 0;
/** One notch of a dial. Fast flicks skip some, because a motor asked too often buzzes instead of ticking. */
export function tick(strong = false) {
  const now = Date.now();
  if (now - last < 32 || !enabled()) return;
  last = now;
  play(strong ? 'notch' : 'tick');
}

/** Choosing an option or stepping a value. */
export const tap = () => ask('tap');
/** A full-size button. */
export const press = () => ask('press');
/** Something was completed, such as a set. */
export const success = () => ask('success');
/** Something was deleted or undone. */
export const remove = () => ask('remove');
/** Something didn't work. */
export const fail = () => ask('error');

const pulses = (gap: number, ...effects: Effect[]) => effects.forEach((effect, i) => (i ? setTimeout(() => ask(effect), i * gap) : ask(effect)));
/** The last set of an exercise, or a whole workout: a knock, then the usual success. */
export const complete = () => pulses(150, 'bump', 'success');

/** A new record: three pulses that build up. */
export const celebrate = () => pulses(130, 'press', 'bump', 'success');
/** A rest is over. Long enough to notice with the phone lying on a bench. */
export const restOver = () => {
  if (enabled()) Vibration.vibrate(400);
};
