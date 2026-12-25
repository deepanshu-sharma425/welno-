import { View } from 'react-native';
import { walkingKcal } from '@/lib/calories';
import { useWeight } from '@/lib/format';
import { connectSteps, useSteps } from '@/lib/steps';
import { useStore } from '@/lib/store';
import { space, useTheme } from '@/theme';
import { Button, Card, T } from './ui';

const copy = {
  checking: ['Checking for step data', null],
  unsupported: ['Step counting works in the Android app.', null],
  install: ['Get Health Connect to see your steps here.', 'Get Health Connect'],
  disconnected: ['See your daily steps here.', 'Connect steps'],
  blocked: ['Steps access is off. In Health Connect, choose Welno and allow all.', 'Open Health Connect'],
  connected: ['Your steps are connected.', null],
  error: ['Couldn’t read your steps.', 'Try again'],
} as const;

/** What walking costs this person. */
export function WalkingNote() {
  const { colors } = useTheme();
  const weight = useWeight();
  const kg = useStore((s) => s.profile.kg);
  const cm = useStore((s) => s.profile.cm);
  return (
    <T variant="small" color={colors.muted}>
      1,000 steps burn about {walkingKcal(1000, { kg, cm })} kcal at {weight.show(kg)}.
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
