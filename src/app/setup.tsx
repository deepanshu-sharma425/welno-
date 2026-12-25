import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AboutYou } from '@/components/AboutYou';
import { GoalPicker, GymDaysPicker, LookPicker } from '@/components/choices';
import { HeightDial, WeightDial } from '@/components/BodySize';
import { LogOut } from '@/components/LogOut';
import { Button, IconButton, Screen, Segments, T } from '@/components/ui';
import { sync } from '@/lib/api';
import { success } from '@/lib/haptics';
import { suggestFood } from '@/lib/nutrition';
import { get, saveFoodGoals, saveProfile, useStore } from '@/lib/store';
import { space, useTheme } from '@/theme';

/** Shown once, after the first login. */
export default function SetupScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const name = useStore((s) => s.account?.name.split(' ')[0] ?? '');
  const units = useStore((s) => s.profile.units);
  const [step, setStep] = useState(0);

  const steps: { title: string; text: string; body: ReactNode }[] = [
    { title: `Hi ${name}, what’s your goal?`, text: 'Your plans, scores and advice are built around this.', body: <GoalPicker /> },
    {
      title: 'What’s your size?', text: 'Slide each scale. This sets your calorie estimates and food goals.',
      body: (
        <View style={{ gap: space.lg }}>
          <Segments options={['Metric', 'Imperial'] as const} value={units} onChange={(u) => saveProfile({ units: u })} />
          <WeightDial />
          <HeightDial />
        </View>
      ),
    },
    { title: 'A little more about you', text: 'Optional, but it makes your calorie numbers more accurate.', body: <AboutYou /> },
    { title: 'How many days a week will you train?', text: 'Reach this number each week to keep your streak.', body: <GymDaysPicker /> },
    { title: 'Pick your look', text: 'You can change this any time in Settings.', body: <LookPicker /> },
  ];
  const { title, text, body } = steps[step];
  const last = step === steps.length - 1;

  const finish = () => {
    success();
    saveFoodGoals(suggestFood(get().profile));
    saveProfile({ kg: get().profile.kg, ready: true }); // The router moves on to Home.
    void sync();
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen>
        <View style={styles.top}>
          {step > 0 && <IconButton name="arrow-back" label="Back" onPress={() => setStep(step - 1)} />}
          <View style={styles.dots} accessible accessibilityLabel={`Step ${step + 1} of ${steps.length}`}>
            {steps.map((s, i) => <View key={s.title} style={[styles.dot, { backgroundColor: i <= step ? colors.accent : colors.sunken }]} />)}
          </View>
        </View>
        <View style={{ gap: space.sm }}>
          <T variant="title">{title}</T>
          <T color={colors.muted}>{text}</T>
        </View>
        {body}
        {step === 0 && <LogOut bg={colors.bg} />}
      </Screen>
      <View style={{ padding: space.xl, paddingBottom: insets.bottom + space.lg }}>
        <Button title={last ? 'Start training' : 'Next'} onPress={() => (last ? finish() : setStep(step + 1))} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 46 },
  dots: { flexDirection: 'row', gap: space.sm },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
