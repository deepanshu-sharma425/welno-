import { useEffect, useState } from 'react';
import { AppState, Linking, Pressable } from 'react-native';
import { alertAccess, allowAlerts, setRestAlert, type AlertAccess } from '@/lib/rest-alert';
import { get, useStore } from '@/lib/store';
import { T } from './ui';

const prompts: Record<Exclude<AlertAccess, 'on'>, string> = {
  off: 'Turn on alerts for when your phone is locked',
  late: 'Allow exact alarms, so alerts come on time',
  blocked: 'Alerts are blocked. Open phone settings',
};

/** The next step towards rest alerts that work with the phone locked. Shows nothing once they do, or when switched off in Settings. */
export function AlertPrompt({ color }: { color: string }) {
  const wanted = useStore((s) => s.look.alerts);
  const [access, setAccess] = useState<AlertAccess>('on');
  useEffect(() => {
    let current = true;
    const check = () => void alertAccess().then((a) => current && setAccess(a), () => {});
    check();
    // Someone may come back from the phone's settings.
    const sub = AppState.addEventListener('change', (next) => next === 'active' && check());
    return () => {
      current = false;
      sub.remove();
    };
  }, []);
  if (!wanted || access === 'on') return null;
  const ask = async () => {
    if (access === 'blocked') return Linking.openSettings();
    setAccess(await allowAlerts());
    // The rest that's running now gets an alert too.
    const { active } = get();
    if (active?.restUntil) setRestAlert(active.restUntil, active.upNext);
  };
  return (
    <Pressable accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}
      onPress={() => void ask().catch(() => {})}>
      <T variant="small" color={color} style={{ textDecorationLine: 'underline' }}>{prompts[access]}</T>
    </Pressable>
  );
}
