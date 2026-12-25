import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Dumbbell } from '@/components/Dumbbell';
import { MetalText } from '@/components/MetalText';
import { RoutineRow, SessionRow } from '@/components/rows';
import { Button, Card, Screen, Segments, T } from '@/components/ui';
import { builtIn } from '@/data/routines';
import { light } from '@/lib/device';
import { editRoutine, startWorkout, useStore } from '@/lib/store';
import { space, useTheme } from '@/theme';

const views = ['Plans', 'History'] as const;
type ViewName = (typeof views)[number];

export default function WorkoutsScreen() {
  const [view, setView] = useState<ViewName>('Plans');
  const header = (
    <>
      <T variant="title">Workouts</T>
      <Segments options={views} value={view} onChange={setView} />
    </>
  );
  if (view === 'History') return <History header={header} />;
  return <Screen>{header}<Plans /></Screen>;
}

function Plans() {
  const { colors } = useTheme();
  const active = useStore((s) => s.active);
  const routines = useStore((s) => s.routines);
  return (
    <>
      <Card style={{ backgroundColor: colors.panel, alignItems: 'center', gap: space.lg, paddingTop: 0 }}>
        <Dumbbell size={280} back={colors.panel} accent={colors.accent} draggable />
        <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.sm }}>
          <T variant="small" color={colors.onPanelMuted}>Workout</T>
          <MetalText>Planner</MetalText>
          <T color={colors.onPanelMuted} style={{ textAlign: 'center' }}>Build a routine you’ll stick to, or start from a ready-made plan.</T>
        </View>
        <Button
          title="Create routine" icon="add" bg={colors.onPanel} color={colors.onFill} style={{ alignSelf: 'stretch' }}
          onPress={() => {
            editRoutine();
            router.push('/routine');
          }}
        />
      </Card>
      <Button
        title={active ? `Resume ${active.title}` : 'Start empty workout'}
        icon="play"
        onPress={() => {
          if (!active) startWorkout();
          router.push('/session');
        }}
      />
      <Button title="Build one for me" icon="flash" bg={colors.surface} onPress={() => router.push('/generate')} />
      {routines.length > 0 && (
        <View style={{ gap: space.md }}>
          <T variant="heading">Your routines</T>
          {routines.map((r) => <RoutineRow key={r.id} routine={r} />)}
        </View>
      )}
      <View style={{ gap: space.md }}>
        <T variant="heading">Ready-made plans</T>
        {builtIn.map((r) => <RoutineRow key={r.id} routine={r} />)}
      </View>
    </>
  );
}

function History({ header }: { header: React.ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const sessions = useStore((s) => s.sessions);
  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      data={sessions}
      keyExtractor={(s) => s.id}
      renderItem={({ item }) => <SessionRow session={item} />}
      initialNumToRender={8} windowSize={light ? 5 : 9}
      ListHeaderComponent={<View style={{ gap: space.xl, marginBottom: space.sm }}>{header}</View>}
      ListEmptyComponent={<T color={colors.muted}>Workouts you finish show up here with their calories and score.</T>}
      contentContainerStyle={{ padding: space.xl, paddingTop: insets.top + space.lg, gap: space.md }}
      showsVerticalScrollIndicator={false}
    />
  );
}
