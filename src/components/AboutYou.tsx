import { useState } from 'react';
import { View } from 'react-native';
import { ageOf, bornFor, type Sex } from '@/lib/calories';
import { saveProfile, useStore } from '@/lib/store';
import { space, useTheme } from '@/theme';
import { Field } from './Field';
import { Segments, T } from './ui';

const choices = ['Female', 'Male', 'Skip'] as const;

/** Name, age and sex. First-time setup passes `answered` so that "Skip" isn't already chosen before anyone has looked. */
export function AboutYou({ answered = true, onAnswer }: { answered?: boolean; onAnswer?: () => void }) {
  const { colors } = useTheme();
  const account = useStore((s) => s.account?.name ?? '');
  const { name, born, sex } = useStore((s) => s.profile);
  const [called, setCalled] = useState(name ?? account);
  const [age, setAge] = useState(() => String(ageOf(born) ?? ''));
  return (
    <View style={{ gap: space.lg }}>
      <Field label="Name" value={called} placeholder={account} placeholderTextColor={colors.muted} autoComplete="name" textContentType="name" maxLength={60}
        onChangeText={(t) => {
          setCalled(t);
          saveProfile({ name: t.trim() || null });
        }} />
      <View style={{ gap: space.xs }}>
        <Field label="Age" value={age} keyboardType="number-pad" maxLength={2} placeholder="Years" placeholderTextColor={colors.muted}
          onChangeText={(t) => {
            const digits = t.replace(/\D/g, '');
            setAge(digits);
            saveProfile({ born: bornFor(Number(digits)) });
          }} />
        {age.length === 2 && born === null && <T variant="small" color={colors.error} accessibilityLiveRegion="polite">Enter an age from 13 to 99.</T>}
      </View>
      <View style={{ gap: space.xs }}>
        <T variant="label">Sex</T>
        <Segments options={choices} value={sex ?? (answered ? 'Skip' : null)} onChange={(v) => {
          saveProfile({ sex: v === 'Skip' ? null : (v satisfies Sex) });
          onAnswer?.();
        }} />
        <T variant="small" color={colors.muted}>The energy formula differs for female and male bodies. Pick what fits yours best, or skip it.</T>
      </View>
    </View>
  );
}
