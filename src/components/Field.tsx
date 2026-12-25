import { TextInput, View, type TextInputProps } from 'react-native';
import { fonts } from '@/lib/fonts';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { T } from './ui';

export function Field({ label, hint, style, ...input }: TextInputProps & { label: string; hint?: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={{ gap: space.xs }}>
      <T variant="label">{label}</T>
      <TextInput {...input} accessibilityLabel={label} style={[styles.input, style]} />
      {hint && <T variant="small" color={colors.muted}>{hint}</T>}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  input: {
    height: 54, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: space.lg,
    ...fonts.regular, fontSize: 16, color: colors.ink,
  },
}));
