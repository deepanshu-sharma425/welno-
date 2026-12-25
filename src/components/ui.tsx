import type { ReactNode } from 'react';
import {
  Pressable, ScrollView, Text, View,
  type PressableProps, type StyleProp, type TextProps, type ViewStyle,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { IconName } from '@/data/routines';
import { fonts } from '@/lib/fonts';
import { press, tap } from '@/lib/haptics';
import { makeStyles, radius, space, useTheme } from '@/theme';

const useVariants = makeStyles(({ colors }) => ({
  // Big letters are set tighter, as Apple does.
  display: { ...fonts.bold, fontSize: 56, lineHeight: 64, letterSpacing: -1.8, color: colors.ink },
  title: { ...fonts.bold, fontSize: 32, lineHeight: 38, letterSpacing: -0.8, color: colors.ink },
  heading: { ...fonts.semibold, fontSize: 19, lineHeight: 25, letterSpacing: -0.35, color: colors.ink },
  label: { ...fonts.semibold, fontSize: 16, lineHeight: 21, letterSpacing: -0.25, color: colors.ink },
  body: { ...fonts.regular, fontSize: 16, lineHeight: 23, letterSpacing: -0.2, color: colors.ink },
  small: { ...fonts.regular, fontSize: 14, lineHeight: 19, letterSpacing: -0.1, color: colors.ink },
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

/** Google wants this within reach of anyone who can log in. */
export function PrivacyLink() {
  const { colors } = useTheme();
  return (
    <Link href="/privacy" asChild>
      <T variant="small" color={colors.muted} style={{ alignSelf: 'center', textDecorationLine: 'underline', padding: space.sm }}>Privacy policy</T>
    </Link>
  );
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

/** White clock and battery, for screens that are always dark. Only while the screen is in front, or lighter ones opened from it get them too. */
export const LightStatusBar = () => (useIsFocused() ? <StatusBar style="light" /> : null);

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
      accessibilityLabel={title} // Without this, Android reads the icon's letter out too.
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
  const { colors } = useTheme();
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
              style={fonts.semibold}>
              {o}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** One of several things to pick, side by side. `fill` shares a row out between them, so five short ones fit on a phone. */
export function Chip({ label, selected, onPress, fill }: { label: string; selected: boolean; onPress: () => void; fill?: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected }} style={[styles.chip, fill && styles.fill, selected && { backgroundColor: colors.ink }]}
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
  fill: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 6 },
  segments: {
    flexDirection: 'row', backgroundColor: colors.sunken, borderRadius: radius.pill, padding: space.xs,
  },
  segment: {
    flex: 1, minHeight: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: space.xs,
  },
}));
