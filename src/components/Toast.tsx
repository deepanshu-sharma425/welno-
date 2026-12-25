import { useEffect } from 'react';
import { View } from 'react-native';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { Button, T } from './ui';

/** A short message at the bottom of the screen that leaves by itself. Give it a new `key` for each message. */
export function Toast({ text, detail, over, onUndo, onDone }: { text: string; detail?: string; /** Shows the detail in red. */ over?: boolean; onUndo?: () => void; onDone: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  useEffect(() => {
    const id = setTimeout(onDone, 6000);
    return () => clearTimeout(id);
  }, [onDone]);
  return (
    <View style={styles.toast} accessibilityLiveRegion="polite">
      <View style={{ flex: 1 }}>
        <T variant="label" color={colors.onPanel}>{text}</T>
        {detail && <T variant="small" color={over ? colors.onPanelOver : colors.onPanelMuted}>{detail}</T>}
      </View>
      {onUndo && <Button title="Undo" bg={colors.panelRaised} color={colors.onPanel} style={{ minHeight: 46 }} onPress={onUndo} />}
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  toast: {
    position: 'absolute', left: space.lg, right: space.lg, bottom: space.lg, flexDirection: 'row', alignItems: 'center', gap: space.md,
    padding: space.lg, borderRadius: radius.lg, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelRaised,
  },
}));
