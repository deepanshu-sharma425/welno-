import { Pressable, StyleSheet, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { IconName } from '@/data/routines';
import { gear as allGear } from '@/data/staples';
import { success, tap } from '@/lib/haptics';
import { saveProfile, setLook, useStore } from '@/lib/store';
import { trainingGoals, type Goal } from '@/lib/training';
import { accents, makeStyles, modes, radius, space, useTheme, type Accent } from '@/theme';
import { Chip, Segments, T } from './ui';

// Settings that appear both in first-time setup and on the Settings screen.

const goalInfo: Record<Goal, { icon: IconName; text: string }> = {
  'Build muscle': { icon: 'body', text: 'More sets of 6 to 15 reps' },
  'Lose fat': { icon: 'flame', text: 'Longer sessions with short rests' },
  'Get stronger': { icon: 'barbell', text: 'Heavy sets of 3 to 6 reps' },
};

export function GoalPicker() {
  const { colors } = useTheme();
  const styles = useStyles();
  const goal = useStore((s) => s.profile.goal);
  return (
    <View style={{ gap: space.md }}>
      {trainingGoals.map((g) => {
        const on = g === goal;
        return (
          <Pressable key={g} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={g}
            onPress={() => {
              tap();
              saveProfile({ goal: g });
            }} style={[styles.goal, on && styles.on]}>
            <Ionicons name={goalInfo[g].icon} size={26} color={on ? colors.onInk : colors.ink} />
            <View style={{ flex: 1 }}>
              <T variant="label" color={on ? colors.onInk : colors.ink}>{g}</T>
              <T variant="small" color={on ? colors.onInkMuted : colors.muted}>{goalInfo[g].text}</T>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function GymDaysPicker() {
  const { colors } = useTheme();
  const styles = useStyles();
  const days = useStore((s) => s.profile.gymDays);
  return (
    <View style={{ flexDirection: 'row', gap: 6 }}>
      {[1, 2, 3, 4, 5, 6, 7].map((n) => (
        <Pressable key={n} accessibilityRole="radio" accessibilityState={{ checked: n === days }}
          accessibilityLabel={`${n} ${n === 1 ? 'day' : 'days'} a week`} onPress={() => {
            tap();
            saveProfile({ gymDays: n });
          }}
          style={[styles.day, n === days && styles.on]}>
          <T variant="heading" color={n === days ? colors.onInk : colors.ink}>{n}</T>
        </Pressable>
      ))}
    </View>
  );
}

const lengths = ['20', '30', '45', '60', '75'] as const;
/** Minutes for a workout that the app builds. */
export function LengthPicker() {
  const minutes = useStore((s) => s.profile.minutes);
  return <Segments options={lengths} value={lengths.find((l) => Number(l) === minutes) ?? null} onChange={(l) => saveProfile({ minutes: Number(l) })} />;
}

export function GearPicker() {
  const { colors } = useTheme();
  const gear = useStore((s) => s.profile.gear);
  return (
    <>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {allGear.map((g) => (
          <Chip key={g} label={g} selected={gear.includes(g)} onPress={() => saveProfile({ gear: gear.includes(g) ? gear.filter((x) => x !== g) : [...gear, g] })} />
        ))}
      </View>
      {gear.length === 0 && <T variant="small" color={colors.muted}>Nothing ticked, so it’s all bodyweight.</T>}
    </>
  );
}

export const onOff = ['On', 'Off'] as const;
export function HapticsPicker() {
  const { colors } = useTheme();
  const on = useStore((s) => s.look.haptics);
  return (
    <>
      <Segments options={onOff} value={onOff[on ? 0 : 1]} onChange={(v) => {
        setLook({ haptics: v === 'On' });
        success(); // Felt only when they were just turned on.
      }} />
      <T variant="small" color={colors.muted}>Small vibrations when you tap, finish a set, turn a dial or a rest ends.</T>
    </>
  );
}

export function LookPicker() {
  const styles = useStyles();
  const { colors } = useTheme();
  const look = useStore((s) => s.look);
  return (
    <View style={{ gap: space.lg }}>
      <Segments options={modes} value={look.mode} onChange={(mode) => setLook({ mode })} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {(Object.keys(accents) as Accent[]).map((name) => {
          const on = name === look.accent;
          return (
            <Pressable key={name} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={`${name} theme`}
              onPress={() => {
                tap();
                setLook({ accent: name });
              }} style={[styles.swatch, on && { borderColor: colors.ink }]}>
              <View style={[styles.fill, { backgroundColor: accents[name] }]}>
                {on && <Ionicons name="checkmark" size={20} color={colors.onFill} />}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const fixed = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });
const useStyles = makeStyles(({ colors }) => ({
  goal: { flexDirection: 'row', alignItems: 'center', gap: space.lg, minHeight: 76, paddingHorizontal: space.xl, borderRadius: radius.lg, backgroundColor: colors.surface },
  day: { ...fixed.center, flex: 1, height: 56, borderRadius: radius.sm, backgroundColor: colors.surface },
  on: { backgroundColor: colors.ink },
  swatch: { ...fixed.center, width: 48, height: 48, borderRadius: 24, borderWidth: 2, borderColor: 'transparent' },
  fill: { ...fixed.center, width: 38, height: 38, borderRadius: 19 },
}));
