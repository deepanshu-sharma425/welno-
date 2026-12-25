import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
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
  success: [version >= 30 ? AndroidHaptics.Confirm : AndroidHaptics.Context_Click, () => Haptics.notificationAsync(Notice.Success)],
} as const;
type Effect = keyof typeof effects;

function play(effect: Effect) {
  const [onAndroid, onApple] = effects[effect];
  (android ? Haptics.performAndroidHapticsAsync(onAndroid) : onApple()).catch(quiet);
}

const strength: Effect[] = ['tick', 'notch', 'tap', 'press', 'bump', 'success'];
let waiting: Effect | null = null;
/** One touch gives one effect. When a button and what it does both ask, only the strongest plays, a moment later. */
function ask(effect: Effect) {
  if (!enabled()) return;
  if (waiting === null) {
    void Promise.resolve().then(() => {
      if (waiting) play(waiting);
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

/** A new record: three pulses that build up. */
export function celebrate() {
  (['press', 'bump', 'success'] as const).forEach((effect, i) => setTimeout(() => ask(effect), i * 130));
}
