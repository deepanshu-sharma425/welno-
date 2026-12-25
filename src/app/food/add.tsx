import { memo, useDeferredValue, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton, T, Touch } from '@/components/ui';
import { fonts } from '@/lib/fonts';
import { useFoodIndex } from '@/lib/foods';
import { mealAt, searchFoods, type Food } from '@/lib/nutrition';
import { useStore } from '@/lib/store';
import { dayKey } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';

export default function AddFoodScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const params = useLocalSearchParams<{ day?: string; meal?: string }>();
  const [fallback] = useState(() => ({ day: dayKey(new Date()), meal: mealAt(new Date().getHours()) }));
  const day = params.day ?? fallback.day;
  const meal = params.meal ?? fallback.meal;
  const insets = useSafeAreaInsets();
  const index = useFoodIndex();
  const log = useStore((s) => s.food);
  const custom = useStore((s) => s.customFoods);
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query);

  const recent = useMemo(() => {
    const seen = new Map<string, Food>(custom.map((f) => [f.name, f]));
    for (const d of Object.keys(log).sort().reverse().slice(0, 30)) for (const e of log[d].slice().reverse()) if (!seen.has(e.food.name)) seen.set(e.food.name, e.food);
    return [...seen.values()].slice(0, 30);
  }, [log, custom]);
  const searching = search.trim() !== '';
  const shown = useMemo(() => (searching && index ? searchFoods(index, search) : searching ? [] : recent), [index, search, searching, recent]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.lg }]}>
      <View style={styles.header}>
        <IconButton name="close" label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/food'))} />
        <T variant="title" style={{ flex: 1 }}>Add to {meal.toLowerCase()}</T>
      </View>
      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput value={query} onChangeText={setQuery} autoFocus autoCorrect={false} accessibilityLabel="Search foods"
          placeholder={index ? `Search ${index.length.toLocaleString('en')} foods` : 'Loading foods'}
          placeholderTextColor={colors.muted} style={styles.input} />
      </View>
      <FlatList
        data={shown}
        keyExtractor={(f) => f.name}
        renderItem={({ item }) => <Row food={item} day={day} meal={meal} />}
        keyboardShouldPersistTaps="handled" initialNumToRender={12} windowSize={7}
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: insets.bottom + space.xl }}
        ListHeaderComponent={!searching && shown.length > 0 ? <T variant="heading">Recent and your foods</T> : undefined}
        ListEmptyComponent={searching && !index ? <ActivityIndicator color={colors.ink} /> : (
          <T color={colors.muted}>{searching ? 'No match. Try a simpler name, or add it yourself.' : 'Search for a food to log it. Foods you use will be listed here.'}</T>
        )}
        ListFooterComponent={
          <Button title="Create your own food" icon="add" bg={colors.surface} style={{ marginTop: space.lg }}
            onPress={() => router.push({ pathname: '/food/create', params: { day, meal, name: query.trim() } })} />
        }
      />
    </View>
  );
}

const Row = memo(function Row({ food, day, meal }: { food: Food; day: string; meal: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Touch accessibilityRole="button" style={styles.row}
      onPress={() => router.push({ pathname: '/food/amount', params: { day, meal, name: food.name } })}>
      <View style={{ flex: 1 }}>
        <T variant="label" numberOfLines={2}>{food.name}</T>
        <T variant="small" color={colors.muted}>
          Per 100 g: protein {Math.round(food.protein)} g, carbs {Math.round(food.carbs)} g, fat {Math.round(food.fat)} g
        </T>
      </View>
      <T variant="label">{Math.round(food.kcal)} kcal</T>
    </Touch>
  );
});

const useStyles = makeStyles(({ colors }) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.xl },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, margin: space.xl, marginBottom: space.lg,
    paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  input: { flex: 1, minWidth: 0, height: 52, ...fonts.regular, fontSize: 16, color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72, paddingVertical: space.md, borderBottomWidth: 1, borderBottomColor: colors.sunken },
}));
