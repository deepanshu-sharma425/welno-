import { View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, PrivacyLink, Screen, T } from '@/components/ui';
import { intro } from '@/lib/metadata';
import { space, useTheme } from '@/theme';

export const generateMetadata = () => intro;

const parts: { title: string; points: string[] }[] = [
  { title: 'What Welno does', points: [
    'Log your sets from 897 exercises, with pictures, steps and a rest timer that starts itself.',
    'See on a 3D body which muscles are tired and which are ready to train.',
    'Get a score for each workout, with what to change next time.',
    'Log your food and weight, and find out how many calories you really burn in a day.',
    'Follow your weight, strength and weekly training on graphs over months.',
    'Calories, scores and plans are estimates to help you train. They aren’t medical advice.',
  ] },
  { title: 'Why Welno asks to log in', points: [
    'Your account keeps your workouts, food and goals safe, and the same on your phone and in the browser.',
    'You can sign up with an email and a password, or continue with Google. From Google, Welno uses your name and email address only to make your account and log you in. It can’t read your Gmail, Drive or anything else.',
  ] },
];

/** What Welno is, for anyone without an account. The server writes it out in full, so search engines and Google's checks can read it. */
export default function AboutScreen() {
  const { colors } = useTheme();
  return (
    <Screen bottomInset>
      <View style={{ gap: space.sm }}>
        <T variant="title" role="heading">Welno</T>
        <T color={colors.muted}>Welno is a workout and food log for Android phones and the web.</T>
      </View>
      {parts.map(({ title, points }) => (
        <Card key={title} style={{ gap: space.md }}>
          <T variant="heading" role="heading">{title}</T>
          {points.map((p) => <T key={p}>{p}</T>)}
        </Card>
      ))}
      <Button title="Open Welno" icon="barbell" onPress={() => router.replace('/')} />
      <PrivacyLink />
    </Screen>
  );
}
