import type { ReactNode } from 'react';
import {
  Pressable, ScrollView, Text, View,
  type PressableProps, type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from '@/data/routines';
import { press, tap } from '@/lib/haptics';
import { makeStyles, radius, space, useTheme } from '@/theme';

const useVariants = makeStyles(({ colors, fonts, dots }) => ({
  display: { fontFamily: fonts.title, fontSize: 56, lineHeight: 62, letterSpacing: -2, color: colors.ink },
  title: { fontFamily: fonts.title, fontSize: 32, lineHeight: 38, letterSpacing: -0.8, color: colors.ink },
  heading: { fontFamily: fonts.semibold, fontSize: dots ? 20 : 18, lineHeight: 25, letterSpacing: dots ? -0.6 : 0, color: colors.ink },
  // Dot letters are wider and lighter, so they are set a little larger and tighter.
  label: { fontFamily: fonts.semibold, fontSize: dots ? 16.5 : 15, lineHeight: 21, letterSpacing: dots ? -0.7 : 0, color: colors.ink },
  body: { fontFamily: fonts.regular, fontSize: dots ? 16.5 : 15, lineHeight: 23, letterSpacing: dots ? -0.7 : 0, color: colors.ink },
  small: { fontFamily: fonts.regular, fontSize: dots ? 14.5 : 13, lineHeight: 18, letterSpacing: dots ? -0.7 : 0, color: colors.ink },
}));

type Variant = 'display' | 'title' | 'heading' | 'label' | 'body' | 'small';
type TProps = TextProps & { variant?: Variant; color?: string };

export function T({ variant = 'body', color, style, ...rest }: TProps) {
  const variants = useVariants();
  return <Text {...rest} style={[variants[variant], color !== undefined && { color }, style]} />;
}

type ScreenProps = { children: ReactNode; topInset?: boolean; bottomInset?: boolean };

export function Screen({ children, topInset = true, bottomInset = false }: ScreenProps) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{
        paddingHorizontal: space.xl,
        paddingTop: topInset ? insets.top + space.lg : space.lg,
        paddingBottom: space.xxl + (bottomInset ? insets.bottom : 0),
        gap: space.xl,
      }}
    >
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  return <View style={[styles.card, style]}>{children}</View>;
}

export function IconTile({ name, bg, color }: {
  name: IconName; bg?: string; color?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.iconTile, { backgroundColor: bg ?? colors.bg }]}>
      <Ionicons name={name} size={22} color={color ?? colors.ink} />
    </View>
  );
}

/** Anything else that can be pressed, such as a row. It answers with a light tick, like everything you touch. */
export const Touch = ({ onPress, ...rest }: PressableProps) => (
  <Pressable accessibilityRole="button" {...rest} onPress={(e) => {
    tap();
    onPress?.(e);
  }} />
);

export function Button({ title, onPress, icon, disabled, bg, color: textColor, style }: {
  title: string; onPress: () => void; icon?: IconName; disabled?: boolean; bg?: string; color?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  // On the accent, text is always black.
  const color = textColor ?? (bg ? colors.ink : colors.onFill);
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        press();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button, { backgroundColor: bg ?? colors.accent }, pressed && styles.pressed, disabled && styles.disabled, style,
      ]}
    >
      {icon && <Ionicons name={icon} size={20} color={color} />}
      <T variant="label" color={color}>{title}</T>
    </Pressable>
  );
}

export function IconButton({ name, label, onPress, disabled, bg, color }: {
  name: IconName; label: string; onPress: () => void; disabled?: boolean; bg?: string; color?: string;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: bg ?? colors.surface }, pressed && styles.pressed, disabled && styles.disabled]}
    >
      <Ionicons name={name} size={22} color={color ?? colors.ink} />
    </Pressable>
  );
}

/** Row of mutually exclusive options. Null means none has been chosen yet. `dark` is for panels that are always dark. */
export function Segments<V extends string>({ options, value, onChange, dark }: {
  options: readonly V[]; value: V | null; onChange: (v: V) => void; dark?: boolean;
}) {
  const { colors, fonts } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.segments, dark && { backgroundColor: colors.panel }]}>
      {options.map((o) => {
        const selected = o === value;
        return (
          <Pressable
            key={o}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => {
              tap();
              onChange(o);
            }}
            style={[styles.segment, selected && { backgroundColor: dark ? colors.onPanel : colors.ink }]}
          >
            <T variant="small" numberOfLines={1} color={dark ? (selected ? colors.onFill : colors.onPanel) : selected ? colors.onInk : colors.ink}
              style={{ fontFamily: fonts.semibold }}>
              {o}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One of several things to pick, side by side. */
export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} style={[styles.chip, selected && { backgroundColor: colors.ink }]}
      onPress={() => {
        tap();
        onPress();
      }}>
      <T variant="small" color={selected ? colors.onInk : colors.ink}>{label}</T>
    </Pressable>
  );
}

/** A labelled value with minus and plus buttons. */
export function Stepper({ label, value, onStep, atMin, dark }: {
  label: string; value: string; onStep: (dir: 1 | -1) => void; atMin?: boolean; dark?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const bg = dark ? colors.panel : colors.bg;
  const color = dark ? colors.onPanel : colors.ink;
  return (
    <View style={styles.stepper}>
      <T color={dark ? colors.onPanelMuted : colors.muted} style={{ flex: 1 }}>{label}</T>
      <IconButton name="remove" label={`Less ${label.toLowerCase()}`} disabled={atMin} onPress={() => onStep(-1)} bg={bg} color={color} />
      <T variant="label" color={color} style={styles.stepperValue}>{value}</T>
      <IconButton name="add" label={`More ${label.toLowerCase()}`} onPress={() => onStep(1)} bg={bg} color={color} />
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  stepper: { flexDirection: 'row', alignItems: 'center' },
  stepperValue: { minWidth: 76, textAlign: 'center' },
  screen: { flex: 1, backgroundColor: colors.bg },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.xl },
  iconTile: {
    width: 48, height: 48, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
  },
  button: {
    minHeight: 56, borderRadius: radius.pill, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl,
  },
  iconButton: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
  },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
  chip: { minHeight: 44, paddingHorizontal: space.lg, borderRadius: radius.pill, backgroundColor: colors.sunken, justifyContent: 'center' },
  segments: {
    flexDirection: 'row', backgroundColor: colors.sunken, borderRadius: radius.pill, padding: space.xs,
  },
  segment: {
    flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: space.xs,
  },
}));
