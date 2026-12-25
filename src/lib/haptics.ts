import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { get } from './store';

const quiet = () => {};
const enabled = () => Platform.OS !== 'web' && get().look.haptics;
const android = Platform.OS === 'android';
const version = android ? Number(Platform.Version) : 0;
const { AndroidHaptics } = Haptics;
// The finer effects only exist on newer versions of Android, and asking an older one for them does nothing at all.
const effects = {
  tick: version >= 34 ? AndroidHaptics.Segment_Frequent_Tick : AndroidHaptics.Clock_Tick,
  strong: version >= 34 ? AndroidHaptics.Segment_Tick : AndroidHaptics.Context_Click,
  tap: AndroidHaptics.Clock_Tick,
  success: version >= 30 ? AndroidHaptics.Confirm : AndroidHaptics.Context_Click,
};

let last = 0;
/** One notch of a dial. Fast flicks skip some, because a motor asked too often buzzes instead of ticking. */
export function tick(strong = false) {
  const now = Date.now();
  if (!enabled() || now - last < 32) return;
  last = now;
  if (android) {
    Haptics.performAndroidHapticsAsync(strong ? effects.strong : effects.tick).catch(quiet);
  } else if (strong) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(quiet);
  else Haptics.selectionAsync().catch(quiet);
}

/** Choosing an option or stepping a value. */
export function tap() {
  if (!enabled()) return;
  if (android) Haptics.performAndroidHapticsAsync(effects.tap).catch(quiet);
  else Haptics.selectionAsync().catch(quiet);
}

/** Something was completed, such as a set. */
export function success() {
  if (!enabled()) return;
  if (android) Haptics.performAndroidHapticsAsync(effects.success).catch(quiet);
  else Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(quiet);
}

/** A new record: three quick pulses. */
export function celebrate() {
  for (const wait of [0, 160, 320]) setTimeout(success, wait);
}
