import { useEffect, type ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { AboutYou } from '@/components/AboutYou';
import { AlertPrompt } from '@/components/AlertPrompt';
import { GoalPicker, GymDaysPicker, LookPicker } from '@/components/choices';
import { LogOut } from '@/components/LogOut';
import { Button, Card, IconButton, Screen, Segments, Stepper, T } from '@/components/ui';
import { number } from '@/lib/format';
import { get, saveFoodGoals, saveProfile, setLook, useStore } from '@/lib/store';
import { sync } from '@/lib/api';
import { tap } from '@/lib/haptics';
import { restingKcal } from '@/lib/calories';
import { useNow } from '@/lib/hooks';
import { suggestFood } from '@/lib/nutrition';
import { useBurn } from '@/lib/use-burn';
import { space, useTheme, type Series } from '@/theme';

const chartColors = ['Colourful', 'One colour'] as const;
const onOff = ['On', 'Off'] as const;
const lettering = ['Dots everywhere', 'Titles only'] as const;

export default function SettingsScreen() {
  const { colors } = useTheme();
  const email = useStore((s) => s.account?.email);
  const units = useStore((s) => s.profile.units);
  const dots = useStore((s) => s.look.dots);
  const vivid = useStore((s) => s.look.vivid);
  const haptics = useStore((s) => s.look.haptics);
  const alerts = useStore((s) => s.look.alerts);
  // Back up once on the way out rather than after every tap.
  useEffect(() => () => void sync(), []);
  return (
    <Screen bottomInset>
      <View style={styles.header}>
        <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/profile'))} />
        <T variant="title">Settings</T>
      </View>
      <Section title="Appearance"><LookPicker /></Section>
      <Section title="Chart colours">
        <Segments options={chartColors} value={chartColors[vivid ? 0 : 1]} onChange={(v) => setLook({ vivid: v === chartColors[0] })} />
        <ColorKey />
      </Section>
      <Section title="Dot letters">
        <Segments options={lettering} value={lettering[dots ? 0 : 1]} onChange={(v) => setLook({ dots: v === lettering[0] })} />
      </Section>
      <Section title="Haptics">
        <Segments options={onOff} value={onOff[haptics ? 0 : 1]} onChange={(v) => {
          setLook({ haptics: v === 'On' });
          tap();
        }} />
      </Section>
      {Platform.OS !== 'web' && (
        <Section title="Rest alerts">
          <Segments options={onOff} value={onOff[alerts ? 0 : 1]} onChange={(v) => setLook({ alerts: v === 'On' })} />
          <T variant="small" color={colors.muted}>Tells you when a rest is over while your phone is locked or you’re in another app.</T>
          <AlertPrompt color={colors.ink} />
        </Section>
      )}
      <Section title="Goal"><GoalPicker /></Section>
      <Section title="Gym days a week">
        <GymDaysPicker />
        <T variant="small" color={colors.muted}>Your streak counts weeks that reach this. Changing it recounts past weeks.</T>
      </Section>
      <Section title="Units">
        <Segments options={['Metric', 'Imperial'] as const} value={units} onChange={(u) => saveProfile({ units: u })} />
      </Section>
      <Section title="About you"><AboutYou /></Section>
      <FoodGoals />
      <Section title="Account">
        <T color={colors.muted}>{email}</T>
        <LogOut bg={colors.surface} />
      </Section>
    </Screen>
  );
}

const measures: [Series, string][] = [['kcal', 'Calories'], ['minutes', 'Minutes'], ['steps', 'Steps'], ['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']];
function ColorKey() {
  const { colors, data } = useTheme();
  return (
    <View style={styles.key}>
      {measures.map(([series, label]) => (
        <View key={series} style={styles.keyItem}>
          <View style={[styles.dot, { backgroundColor: data[series] }]} />
          <T variant="small" color={colors.muted}>{label}</T>
        </View>
      ))}
    </View>
  );
}

function FoodGoals() {
  const { colors } = useTheme();
  const goals = useStore((s) => s.foodGoals);
  const profile = useStore((s) => s.profile);
  const { kcal: burn } = useBurn(useNow(60_000));
  const step = (key: keyof typeof goals, by: number, min: number) => (d: 1 | -1) =>
    saveFoodGoals({ ...goals, [key]: Math.max(min, goals[key] + d * by) });
  return (
    <Section title="Daily food goals">
      <Card style={{ gap: space.sm }}>
        <Stepper label="Kcal" value={number(goals.kcal)} atMin={goals.kcal <= 1200} onStep={step('kcal', 50, 1200)} />
        <Stepper label="Protein" value={`${goals.protein} g`} atMin={goals.protein <= 20} onStep={step('protein', 5, 20)} />
        <Stepper label="Carbs" value={`${goals.carbs} g`} atMin={goals.carbs <= 50} onStep={step('carbs', 5, 50)} />
        <Stepper label="Fat" value={`${goals.fat} g`} atMin={goals.fat <= 20} onStep={step('fat', 5, 20)} />
        <Button title="Suggest for my goal" bg={colors.bg} onPress={() => {
          saveFoodGoals(suggestFood({ ...get().profile, burn }));
        }} />
        <T variant="small" color={colors.muted}>
          {burn !== null ? `Suggestions start from the ${number(burn)} kcal a day your food and weight logs show you burn. Training is already in it, so don’t add workout calories on top.`
            : profile.born === null ? 'Suggestions use your weight and goal. Add your birth year above for a closer one.'
            : `Your body uses about ${number(Math.round(restingKcal(profile) / 10) * 10)} kcal a day at rest. Suggestions add your gym days and goal to that, so don’t add workout calories on top.`}
          {' '}They’re rough estimates, not medical advice.
        </T>
      </Card>
    </Section>
  );
}

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <View style={{ gap: space.md }}>
    <T variant="heading">{title}</T>
    {children}
  </View>
);

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  key: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  keyItem: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
