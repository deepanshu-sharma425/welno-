import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { pictureFor, thumbFor } from '@/data/exercise-images';
import { exerciseIndex, findExercise } from '@/data/routines';
import { useReducedMotion } from '@/lib/hooks';
import { makeStyles, radius, useTheme } from '@/theme';

const icons = { reps: 'barbell', cardio: 'flame', stretch: 'body' } as const;

/** Small picture of the starting position, or an icon where there is none. `done` lays a tick over it. */
export function ExercisePhoto({ name, done = false }: { name: string; done?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const source = thumbFor(exerciseIndex(name));
  return (
    <View style={styles.thumb}>
      {source ? (
        <Image source={source} recyclingKey={name} contentFit="cover" style={StyleSheet.absoluteFill} />
      ) : <Ionicons name={icons[findExercise(name)?.kind ?? 'reps']} size={24} color="#1B1D21" />}
      {done && <View style={styles.done}><Ionicons name="checkmark" size={30} color={colors.onFill} /></View>}
    </View>
  );
}

/** Large picture that moves between the start and end positions. Returns nothing where there is no picture. */
export function ExerciseMotion({ name }: { name: string }) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const [end, setEnd] = useState(false);
  const source = pictureFor(exerciseIndex(name));
  useEffect(() => {
    if (reduced !== false || !source) return;
    const id = setInterval(() => setEnd((e) => !e), 1100);
    return () => clearInterval(id);
  }, [reduced, source]);
  if (!source) return null;

  // Each file holds the start and end positions side by side.
  const frame = (side: 'left' | 'right') => (
    <Image source={source} contentFit="cover" contentPosition={side} style={StyleSheet.absoluteFill} />
  );
  // Without motion, show both positions at once.
  if (reduced) {
    return (
      <View style={styles.pair} accessible accessibilityRole="image" accessibilityLabel={`Start and end position of ${name}`}>
        <Image source={source} contentFit="cover" style={StyleSheet.absoluteFill} />
      </View>
    );
  }
  return (
    <View style={styles.middle}>
      <View style={styles.motion} accessible accessibilityRole="image" accessibilityLabel={`${name}, moving between the start and end position`}>
        <View style={[StyleSheet.absoluteFill, { opacity: end ? 0 : 1 }]}>{frame('left')}</View>
        <View style={[StyleSheet.absoluteFill, { opacity: end ? 1 : 0 }]}>{frame('right')}</View>
      </View>
    </View>
  );
}

/** The grey of the pictures' own background, for the moment before they load. */
const BACKDROP = '#C9CCD2';

const useStyles = makeStyles(({ colors }) => ({
  thumb: { width: 54, height: 54, borderRadius: radius.sm, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: BACKDROP },
  done: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: `${colors.accent}D9` },
  // The width limit has its own box. On phones, `maxWidth` and `aspectRatio` together give a tall frame that cuts the picture.
  // At 320 wide, each 960-pixel half is still sharp on the finest screens.
  middle: { width: '100%', maxWidth: 320, alignSelf: 'center' },
  motion: { aspectRatio: 1, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: BACKDROP },
  pair: { aspectRatio: 2, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: BACKDROP },
}));
