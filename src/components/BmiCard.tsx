import { View } from 'react-native';
import { number, useWeight } from '@/lib/format';
import { isMinor } from '@/lib/calories';
import { bmi } from '@/lib/nutrition';
import { useStore } from '@/lib/store';
import type { Goal } from '@/lib/training';
import { makeStyles, radius, space, useTheme } from '@/theme';
import { Card, T } from './ui';

const FROM = 15;
const TO = 40;
const titles = { Below: 'Below the usual range', Usual: 'In the usual range', Above: 'Above the usual range', 'Well above': 'Well above the usual range' };

function advice(result: ReturnType<typeof bmi>, kg: number, goal: Goal, show: (kg: number) => string) {
  const { band, low, high } = result;
  if (band === 'Below') {
    return goal === 'Lose fat'
      ? 'Losing more isn’t a good idea from here. Consider switching your goal to building muscle, and talk to a doctor if you didn’t mean to lose weight.'
      : `About ${show(low - kg)} more would bring you into the range. Eating a little extra while you train helps.`;
  }
  if (band === 'Usual') {
    return goal === 'Lose fat'
      ? 'You don’t need to weigh less for your height. Lifting while eating enough protein changes your shape without a big drop on the scale.'
      : `Your weight suits your goal to ${goal.toLowerCase()}. Gain slowly if you gain at all.`;
  }
  const muscle = 'BMI can’t tell muscle from fat, so it reads high for people who lift a lot.';
  return goal === 'Lose fat'
    ? `${muscle} If yours is mostly fat, losing around ${show(0.5)} a week is a steady pace.`
    : `${muscle} If yours is mostly fat, the fat loss goal may suit you better. The range tops out at ${show(high)} for your height.`;
}

/** Works out BMI from the weight and height above it. */
export function BmiCard() {
  const { colors } = useTheme();
  const styles = useStyles();
  const { kg, cm, goal, born } = useStore((s) => s.profile);
  const weight = useWeight();
  const result = bmi(kg, cm);
  if (isMinor(born)) {
    return (
      <Card style={{ gap: space.sm }}>
        <T variant="heading">BMI</T>
        <T color={colors.muted}>The usual BMI ranges are for adults. Under 18, a doctor compares it with others of the same age instead.</T>
      </Card>
    );
  }
  const at = (v: number) => `${((Math.min(Math.max(v, FROM), TO) - FROM) / (TO - FROM)) * 100}%` as const;
  return (
    <Card style={{ gap: space.lg }}>
      <View style={styles.top}>
        <View>
          <T variant="small" color={colors.muted}>BMI</T>
          <T variant="display">{number(result.value, 1)}</T>
        </View>
        <T variant="label" style={styles.title}>{titles[result.band]}</T>
      </View>
      <View accessible accessibilityLabel={`BMI ${number(result.value, 1)}. The usual range is 18.5 to 25.`}>
        <View style={styles.scale}>
          <View style={[styles.usual, { left: at(18.5), right: `${((TO - 25) / (TO - FROM)) * 100}%` }]} />
          <View style={[styles.pin, { left: at(result.value) }]} />
        </View>
        <View style={{ height: 18 }}>
          {[18.5, 25, 30].map((v) => <T key={v} variant="small" color={colors.muted} style={[styles.number, { left: at(v) }]}>{v}</T>)}
        </View>
      </View>
      <T>For your height, the usual range is {weight.show(result.low)} to {weight.show(result.high)}.</T>
      <T color={colors.muted}>{advice(result, kg, goal, weight.show)}</T>
      <T variant="small" color={colors.muted}>
        BMI is a rough guide for adults, not a diagnosis. It doesn’t suit pregnancy, under-18s or very muscular
        people, and for some groups, including people of Asian descent, health risks can start at a lower number.
      </T>
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  top: { flexDirection: 'row', alignItems: 'flex-end', gap: space.lg },
  title: { flex: 1, textAlign: 'right', paddingBottom: space.sm },
  scale: { height: 14, borderRadius: radius.pill, backgroundColor: colors.sunken, marginVertical: space.sm },
  usual: { position: 'absolute', top: 0, bottom: 0, backgroundColor: colors.muted },
  pin: { position: 'absolute', top: -5, width: 8, height: 24, marginLeft: -4, borderRadius: 4, backgroundColor: colors.accent, borderWidth: 1, borderColor: colors.surface },
  number: { position: 'absolute', width: 48, marginLeft: -24, textAlign: 'center' },
}));
