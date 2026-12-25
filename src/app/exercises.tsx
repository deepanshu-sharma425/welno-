import { memo, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisePhoto } from '@/components/ExercisePhoto';
import { IconButton, T } from '@/components/ui';
import { defaultTarget, exercises, type Exercise } from '@/data/routines';
import { tap } from '@/lib/haptics';
import { toggleExercise, useStore } from '@/lib/store';
import { muscleNames, type Muscle } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';

const muscles = Object.keys(muscleNames) as Muscle[];
const searchable = new Map(exercises.map((e) => [e.name, `${e.name} ${e.equipment}`.toLowerCase().replace(/-/g, ' ')]));
const ROW = 76;

export default function ExercisesScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { to } = useLocalSearchParams<{ to: string }>();
  const target = to === 'routine' ? 'routine' : 'workout';
  const insets = useSafeAreaInsets();
  const active = useStore((s) => s.active);
  const draft = useStore((s) => s.draft);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  // Typing stays smooth while the list catches up.
  const search = useDeferredValue(query);

  const shown = useMemo(() => {
    const words = search.toLowerCase().replace(/-/g, ' ').split(/\s+/).filter(Boolean);
    return exercises.filter((e) => (!muscle || e.primary.includes(muscle)) && words.every((w) => searchable.get(e.name)!.includes(w)));
  }, [search, muscle]);
  const added = useMemo(
    () => new Set((target === 'routine' ? draft?.items : active?.exercises)?.map((e) => e.name)), [target, draft, active]);
  const logged = useMemo(
    () => new Set(target === 'workout' ? active?.exercises.filter((e) => e.sets.length).map((e) => e.name) : []), [target, active]);

  return (
    <View style={[styles.root, { paddingTop: insets.top + space.lg }]}>
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <T variant="title">Exercises</T>
          <T variant="small" color={colors.muted}>{added.size} selected. Tap one for help.</T>
        </View>
        <IconButton name="checkmark" label="Done adding" onPress={() => (router.canGoBack() ? router.back() : router.replace('/workouts'))} />
      </View>
      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput
          value={query} onChangeText={setQuery} placeholder={`Search ${exercises.length} exercises`}
          accessibilityLabel="Search exercises" placeholderTextColor={colors.muted} autoCorrect={false} style={styles.input}
        />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, flexShrink: 0 }} contentContainerStyle={styles.chips}>
        {muscles.map((m) => {
          const on = m === muscle;
          return (
            <Pressable key={m} accessibilityRole="button" accessibilityState={{ selected: on }}
              onPress={() => setMuscle(on ? null : m)} style={[styles.chip, on && { backgroundColor: colors.ink }]}>
              <T variant="small" color={on ? colors.onInk : colors.ink}>{muscleNames[m]}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <FlatList
        data={shown}
        extraData={[added, logged]}
        keyExtractor={(e) => e.name}
        renderItem={({ item }) => <Row exercise={item} added={added.has(item.name)} logged={logged.has(item.name)} to={target} />}
        getItemLayout={(_, index) => ({ length: ROW, offset: ROW * index, index })}
        initialNumToRender={10} windowSize={7} removeClippedSubviews
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: insets.bottom + space.xl }}
        ListEmptyComponent={<T color={colors.muted}>No exercises match. Try fewer words or another muscle.</T>}
      />
    </View>
  );
}

const Row = memo(function Row({ exercise, added, logged, to }: { exercise: Exercise; added: boolean; logged: boolean; to: 'workout' | 'routine' }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityLabel={`How to do ${exercise.name}`} style={styles.open}
        onPress={() => router.push({ pathname: '/exercise', params: { name: exercise.name, to } })}>
        <ExercisePhoto name={exercise.name} />
        <View style={{ flex: 1 }}>
          <T variant="label" numberOfLines={1}>{exercise.name}</T>
          <T variant="small" color={colors.muted} numberOfLines={1}>
            {logged ? 'Has logged sets' : `${exercise.primary.map((m) => muscleNames[m]).join(', ')}, ${exercise.equipment.toLowerCase()}`}
          </T>
        </View>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={logged ? `${exercise.name}, has logged sets` : `${added ? 'Remove' : 'Add'} ${exercise.name}`}
        accessibilityState={{ selected: added }} disabled={logged} style={styles.tick}
        onPress={() => {
          tap();
          toggleExercise(to, { name: exercise.name, ...defaultTarget(exercise) });
        }}>
        <Ionicons name={added ? 'checkmark-circle' : 'checkmark-circle-outline'} size={32} color={added ? colors.accent : colors.muted} />
      </Pressable>
    </View>
  );
});

const useStyles = makeStyles(({ colors, fonts }) => ({
  root: { flex: 1, backgroundColor: colors.bg },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.xl },
  search: {
    flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: space.xl, marginTop: space.lg,
    paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.surface,
  },
  input: { flex: 1, minWidth: 0, height: 52, fontFamily: fonts.regular, fontSize: 16, color: colors.ink },
  chips: { gap: space.sm, paddingHorizontal: space.xl, paddingVertical: space.md },
  chip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.sunken, justifyContent: 'center' },
  open: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: space.md },
  tick: { width: 52, height: '100%', alignItems: 'flex-end', justifyContent: 'center' },
  row: { height: ROW, flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: colors.sunken },
}));
