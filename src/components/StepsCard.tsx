import { View } from 'react-native';
import { connectSteps, useSteps } from '@/lib/steps';
import { space, useTheme } from '@/theme';
import { Button, Card, T } from './ui';

const copy = {
  checking: ['Checking for step data', null],
  unsupported: ['Step counting works in the installed Android app. It isn’t available in Expo Go, on iPhone or on the web.', null],
  install: ['Your phone needs Health Connect, Android’s own health data service, to share steps.', 'Get Health Connect'],
  disconnected: ['Read your daily steps from Android’s Health Connect. Nothing is changed there.', 'Connect steps'],
  blocked: ['Steps access is off. In Health Connect, open App permissions and allow Steps for Fitness.', 'Open Health Connect'],
  connected: ['Steps come from Health Connect.', null],
  error: ['Couldn’t read steps from Health Connect.', 'Try again'],
} as const;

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
      {action && <Button title={action} icon="footsteps" onPress={() => void connectSteps()} />}
    </Card>
  );
}
