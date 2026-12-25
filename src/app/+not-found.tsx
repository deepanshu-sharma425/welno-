import { router } from 'expo-router';
import { Button, Card, Screen, T } from '@/components/ui';
import { space } from '@/theme';

/** Shown for links that lead nowhere. */
export default function NotFoundScreen() {
  return (
    <Screen>
      <T variant="title">Page not found</T>
      <Card style={{ gap: space.lg }}>
        <T>This link doesn’t lead to anything in Welno.</T>
        <Button title="Go home" icon="home" onPress={() => router.replace('/')} />
      </Card>
    </Screen>
  );
}
