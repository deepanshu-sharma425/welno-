import { createContext, use } from 'react';
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from 'react-native';

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 };
export const radius = { sm: 12, md: 18, lg: 28, pill: 999 };

/** Colour themes. All are bright enough for black text on top. */
export const accents = {
  Red: '#F0322B', Orange: '#FF8A1F', Yellow: '#F5C518', Green: '#35C26B', Blue: '#4C93FF', Pink: '#FF6B9A',
};
export type Accent = keyof typeof accents;
export const modes = ['System', 'Light', 'Dark'] as const;
export type Mode = (typeof modes)[number];

const light = {
  bg: '#EFEFEF', surface: '#FFFFFF', sunken: '#DEDEDE',
  /** Text, and the fill of whatever is selected. */
  ink: '#0B0B0B', onInk: '#FFFFFF', onInkMuted: '#A8A8A8', muted: '#5C5C5C', error: '#B8160F',
  /** Panels that stay dark in both modes, such as the rings and the live workout. */
  panel: '#0B0B0B', panelRaised: '#242424',
};
const dark: typeof light = {
  bg: '#000000', surface: '#1A1A1A', sunken: '#2B2B2B',
  ink: '#F4F4F4', onInk: '#0B0B0B', onInkMuted: '#5C5C5C', muted: '#A3A3A3', error: '#FF8A80',
  panel: '#1A1A1A', panelRaised: '#303030',
};
const shared = {
  onPanel: '#FFFFFF', onPanelMuted: '#A8A8A8',
  /** Greys that set things apart where the accent would be too much. */
  light: '#D2D2D2', mid: '#969696',
  /** Text on the accent and on the greys above. */
  onFill: '#0B0B0B',
};
export type Colors = typeof light & typeof shared & { accent: string };

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [channels(a), channels(b)];
  return `#${x.map((c, i) => Math.round(c + (y[i] - c) * t).toString(16).padStart(2, '0')).join('')}`;
};

/**
 * One colour per measure, the same on every screen. Each group of three was checked to stay distinct for people with
 * colour-blindness, on the light and the dark surface. Always shown next to a label.
 */
const vivid = {
  light: { kcal: '#F47230', minutes: '#257DE0', steps: '#00B894', protein: '#6A4CE2', carbs: '#F2A600', fat: '#EE7FAC' },
  dark: { kcal: '#E76624', minutes: '#338CED', steps: '#00A888', protein: '#9887EF', carbs: '#D28E05', fat: '#E24D8B' },
};
export type Series = keyof typeof vivid.light;

export type Look = { mode: Mode; accent: Accent; /** Dot-matrix letters everywhere, or only for titles and big numbers. */ dots: boolean; haptics: boolean; /** A separate colour for each measure, or the accent and greys. */ vivid: boolean; /** A notification when a rest ends while the app isn't open. */ alerts: boolean };

/** Rested to hardest worked, in 32 steps so tiny changes don't redraw. The far end moves away from the background so it always stands out. */
function heatRamp(accent: string, onDark: boolean, rested: string) {
  const ramp = [rested, mix(rested, accent, 0.45), accent, mix(accent, onDark ? '#FFFFFF' : '#000000', 0.55)];
  const steps = Array.from({ length: 33 }, (_, k) => {
    const at = (k / 32) * (ramp.length - 1);
    const i = Math.min(Math.floor(at), ramp.length - 2);
    return mix(ramp[i], ramp[i + 1], at - i);
  });
  return (value: number) => steps[Math.round(Math.min(Math.max(value, 0), 1) * 32)];
}

function build(isDark: boolean, accentName: Accent, dots: boolean, many: boolean) {
  const accent = accents[accentName];
  const colors: Colors = { ...(isDark ? dark : light), ...shared, accent };
  const plain: Record<Series, string> = {
    kcal: accent, minutes: shared.light, steps: shared.mid, protein: accent, carbs: shared.light, fat: shared.mid,
  };
  return {
    isDark, dots, colors, vivid: many,
    /** Chart colours for normal surfaces, and for panels that are always dark. */
    data: many ? vivid[isDark ? 'dark' : 'light'] : plain,
    panelData: many ? vivid.dark : plain,
    fonts: dots
      ? { regular: 'Doto_800ExtraBold', semibold: 'Doto_900Black', title: 'Doto_900Black' }
      : { regular: 'SpaceGrotesk_400Regular', semibold: 'SpaceGrotesk_600SemiBold', title: 'Doto_900Black' },
    /** Body map colour for 0 (rested) to 1 (hardest), for normal surfaces and for panels that are always dark. */
    heat: heatRamp(accent, isDark, isDark ? '#3A3A3A' : '#DADADA'),
    panelHeat: heatRamp(accent, true, '#7A7A7A'),
  };
}
export type Theme = ReturnType<typeof build>;

const built = new Map<string, Theme>();
export function getTheme({ mode, accent, dots, vivid: many }: Look, systemDark: boolean): Theme {
  const isDark = mode === 'System' ? systemDark : mode === 'Dark';
  const key = `${isDark}${accent}${dots}${many}`;
  if (!built.has(key)) built.set(key, build(isDark, accent, dots, many));
  return built.get(key)!;
}

export const ThemeContext = createContext<Theme>(build(false, 'Red', true, true));
export const useTheme = () => use(ThemeContext);

type Styles<K extends string> = Record<K, ViewStyle | TextStyle | ImageStyle>;
/** Like StyleSheet.create, but rebuilt when the theme changes. Returns a hook. */
export function makeStyles<T extends Styles<string>>(factory: (theme: Theme) => T & Styles<string>) {
  const made = new Map<Theme, T>();
  return function useStyles(): T {
    const theme = useTheme();
    if (!made.has(theme)) made.set(theme, StyleSheet.create(factory(theme)) as T);
    return made.get(theme)!;
  };
}
