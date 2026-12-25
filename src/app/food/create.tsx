import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Field } from '@/components/Field';
import { Button, IconButton, Screen, T } from '@/components/ui';
import { fail, success } from '@/lib/haptics';
import { addCustomFood } from '@/lib/store';
import { space, useTheme } from '@/theme';

const fields = [['grams', 'Serving size in grams'], ['kcal', 'Calories'], ['protein', 'Protein in grams'], ['carbs', 'Carbs in grams'], ['fat', 'Fat in grams']] as const;
const empty = { grams: '100', kcal: '', protein: '', carbs: '', fat: '' };

export default function CreateFoodScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ day?: string; meal?: string; name?: string }>();
  const [name, setName] = useState(params.name ?? '');
  const [values, setValues] = useState(empty);
  const [error, setError] = useState('');

  const refuse = (problem: string) => {
    fail();
    setError(problem);
  };
  const save = () => {
    const n = Object.fromEntries(fields.map(([k]) => [k, Number(values[k].replace(',', '.') || 0)])) as Record<keyof typeof empty, number>;
    if (!name.trim()) return refuse('Give the food a name.');
    if (Object.values(n).some((v) => !(v >= 0))) return refuse('Use numbers only.');
    if (!(n.grams > 0) || n.grams > 5000) return refuse('The serving size must be between 1 and 5,000 grams.');
    if (values.kcal === '') return refuse('Enter the calories in one serving.');
    if (n.protein + n.carbs + n.fat > n.grams * 1.02) return refuse('Protein, carbs and fat add up to more than the serving weighs. Check the numbers.');
    if (n.kcal > n.grams * 9.1) return refuse('That’s more calories than pure fat has. Check the numbers.');
    const per100 = (v: number) => (v * 100) / n.grams;
    success();
    addCustomFood({
      name: name.trim(), custom: true, kcal: per100(n.kcal), protein: per100(n.protein), carbs: per100(n.carbs), fat: per100(n.fat),
      portions: [{ label: 'serving', grams: n.grams }],
    });
    router.replace({ pathname: '/food/amount', params: { day: params.day ?? '', meal: params.meal ?? '', name: name.trim() } });
  };

  return (
    <Screen bottomInset>
      <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/food'))} />
      <View>
        <T variant="title">Create a food</T>
        <T color={colors.muted}>Copy the numbers for one serving from the label or recipe.</T>
      </View>
      <View style={{ gap: space.lg }}>
        <Field label="Food name" value={name} onChangeText={setName} maxLength={80} />
        {fields.map(([key, label]) => (
          <Field key={key} label={label} value={values[key]} onChangeText={(v) => setValues((s) => ({ ...s, [key]: v }))}
            keyboardType="decimal-pad" maxLength={7} />
        ))}
      </View>
      {error !== '' && <T accessibilityRole="alert" color={colors.error}>{error}</T>}
      <Button title="Save food" onPress={save} />
    </Screen>
  );
}
