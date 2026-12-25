import { useState } from 'react';
import { View } from 'react-native';
import type { Sex } from '@/lib/calories';
import { saveProfile, useStore } from '@/lib/store';
import { space, useTheme } from '@/theme';
import { Field } from './Field';
import { Segments, T } from './ui';

const choices = ['Female', 'Male', 'Skip'] as const;

/** Birth year and sex, both optional. */
export function AboutYou() {
  const { colors } = useTheme();
  const born = useStore((s) => s.profile.born);
  const sex = useStore((s) => s.profile.sex);
  const [year, setYear] = useState(born === null ? '' : String(born));
  const now = new Date().getFullYear();
  const valid = (n: number) => n >= now - 100 && n <= now - 13;
  const wrong = year.length === 4 && !valid(Number(year));
  return (
    <View style={{ gap: space.lg }}>
      <Field label="Birth year" value={year} keyboardType="number-pad" maxLength={4} placeholder="Optional" placeholderTextColor={colors.muted}
        onChangeText={(t) => {
          const digits = t.replace(/\D/g, '');
          setYear(digits);
          if (digits === '') saveProfile({ born: null });
          else if (digits.length === 4 && valid(Number(digits))) saveProfile({ born: Number(digits) });
        }} />
      {wrong && <T color={colors.error} accessibilityLiveRegion="polite">Enter a year from {now - 100} to {now - 13}.</T>}
      <View style={{ gap: space.xs }}>
        <T variant="label">Sex</T>
        <Segments options={choices} value={sex ?? 'Skip'} onChange={(v) => saveProfile({ sex: v === 'Skip' ? null : (v satisfies Sex) })} />
        <T variant="small" color={colors.muted}>The energy formula differs for female and male bodies. Pick what fits yours best, or skip it.</T>
      </View>
    </View>
  );
}
