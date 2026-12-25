import { useEffect, useState } from 'react';
import { AccessibilityInfo, BackHandler, Platform } from 'react-native';

/** The current time, refreshed on an interval. */
export function useNow(everyMs: number, running = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs, running]);
  return now;
}

/** Null until the system setting is known. */
export function useReducedMotion() {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => setReduced(false));
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    return () => sub.remove();
  }, []);
  return reduced;
}

/** Makes Android's Back button step back inside a screen instead of leaving it. Null leaves Back as it is. */
export function useBack(onBack: (() => void) | null) {
  useEffect(() => {
    if (!onBack || Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);
}
