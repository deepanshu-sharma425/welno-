import { View } from 'react-native';
import { router } from 'expo-router';
import type { Metadata } from 'expo-router/server';
import { Card, IconButton, Screen, T } from '@/components/ui';
import { space, useTheme } from '@/theme';

export const generateMetadata = (): Metadata => ({ title: 'Privacy policy | Welno', description: 'What the Welno workout and food log stores about you, and why.' });

/** Who to ask about their data. Shown to everyone. */
const CONTACT = 'chuiwaldeepanshu@gmail.com';
const UPDATED = '25 December 2026';

/** Keep this true: change it whenever the app starts to store or share something else. */
const parts: { title: string; points: string[] }[] = [
  { title: 'What we store', points: [
    'Your account: name, email and password. The password is scrambled, so nobody can read it.',
    'What you enter: age, sex, height, weight, goals, equipment, workouts, routines and food.',
    'For each login: the IP address and the type of browser or phone, to keep accounts safe.',
  ] },
  { title: 'If you use Google', points: [
    'Google gives us your name, your email, the address of your profile picture, an ID for your account and login keys. We use them only to log you in and show your name.',
    'We never see your Google password, and we can’t read your Gmail, Drive or anything else.',
    'We don’t sell this data, use it for ads or train AI with it.',
  ] },
  { title: 'What stays on your device', points: ['Steps, water and how the app looks.'] },
  { title: 'Who else handles it', points: [
    'Expo runs our server. Neon keeps our database, in the United States.',
    'Groq writes the coach’s note. It gets the workout, its score and your goal, but not your name or email.',
    'We don’t sell your data or share it with anyone else. There are no ads and no trackers.',
  ] },
  { title: 'Cookies', points: ['The website uses cookies only to log you in and keep you logged in.'] },
  { title: 'Seeing or deleting your data', points: [
    'We keep your data for as long as you have an account.',
    'Ask us for a copy, or to delete your account and everything in it. Write from the email you log in with.',
  ] },
];

/** Open to everyone, also without an account. */
export default function PrivacyScreen() {
  const { colors } = useTheme();
  return (
    <Screen bottomInset>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
        <T variant="title">Privacy policy</T>
      </View>
      <T color={colors.muted}>Welno is a workout and food log. This page says what it stores about you, and why. Last changed on {UPDATED}.</T>
      {parts.map(({ title, points }) => (
        <Card key={title} style={{ gap: space.md }}>
          <T variant="heading">{title}</T>
          {points.map((p) => <T key={p}>{p}</T>)}
        </Card>
      ))}
      <Card style={{ gap: space.md }}>
        <T variant="heading">Contact</T>
        <T selectable>{CONTACT}</T>
      </Card>
    </Screen>
  );
}
