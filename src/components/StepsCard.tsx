import { View } from 'react-native';
import { walkingKcal } from '@/lib/calories';
import { useWeight } from '@/lib/format';
import { connectSteps, useSteps } from '@/lib/steps';
import { useStore } from '@/lib/store';
import { space, useTheme } from '@/theme';
import { Button, Card, T } from './ui';

const copy = {
  checking: ['Checking for step data', null],
  unsupported: ['Step counting works in the installed Android app. It isn’t available in Expo Go, on iPhone or on the web.', null],
  install: ['Your phone needs Health Connect, Android’s own health data service, to share steps.', 'Get Health Connect'],
  disconnected: ['Read your daily steps from Android’s Health Connect. Nothing is changed there.', 'Connect steps'],
  blocked: ['Steps access is off. In Health Connect, choose Welno and allow all.', 'Open Health Connect'],
  connected: ['Steps come from Health Connect.', null],
  error: ['Couldn’t read steps from Health Connect.', 'Try again'],
} as const;

/** What walking costs this person. */
export function WalkingNote() {
  const { colors } = useTheme();
  const weight = useWeight();
  const kg = useStore((s) => s.profile.kg);
  const cm = useStore((s) => s.profile.cm);
  return (
    <T variant="small" color={colors.muted}>
      At {weight.show(kg)}, every 1,000 steps burn about {walkingKcal(1000, { kg, cm })} kcal. The more you weigh, the more each step burns.
    </T>
  );
}

export function StepsCard() {
  const { colors } = useTheme();
  const { status } = useSteps();
  const [text, action] = copy[status];
  return (
    <Card style={{ gap: space.lg }}>
      <View style={{ gap: space.xs }}>
        <T variant="heading">Steps</T>
        <T color={colors.muted}>{text}</T>
      </View>
      <WalkingNote />
      {action && <Button title={action} icon="footsteps" onPress={() => void connectSteps()} />}
    </Card>
  );
}
