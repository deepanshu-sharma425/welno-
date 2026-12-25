import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { TrendChart } from '@/components/TrendChart';
import { Button, Card, IconButton, Screen, T } from '@/components/ui';
import { sync } from '@/lib/api';
import { burnHistory, KCAL_PER_KG, type Burn, type Missing } from '@/lib/burn';
import { number, shortDate, useWeight } from '@/lib/format';
import { success } from '@/lib/haptics';
import { useNow } from '@/lib/hooks';
import { suggestFood } from '@/lib/nutrition';
import { saveFoodGoals, useStore } from '@/lib/store';
import { useBurn } from '@/lib/use-burn';
import { makeStyles, radius, space, useTheme } from '@/theme';

const kcal = (n: number) => `${number(Math.round(n / 10) * 10)} kcal`;
const signed = (n: number, text: string) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${text}`;

/** What someone burns in a day, worked out from their own food log and weight. */
export default function BurnScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const now = useNow(60_000);
  const { result, intake, resting, usual } = useBurn(now);
  const weights = useStore((s) => s.profile.weights);
  const history = useMemo(() => burnHistory(intake, weights, resting, now), [intake, weights, resting, now]);
  const burn = 'burn' in result ? result.burn : null;

  return (
    <Screen bottomInset>
      <View style={styles.header}>
        <IconButton name="arrow-back" label="Go back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/food'))} />
        <T variant="title">Real burn</T>
      </View>

      {!burn ? <Waiting missing={(result as { missing: Missing }).missing} usual={usual} /> : burn.odd ? <Odd burn={burn} /> : (
        <>
          <Card style={{ gap: space.sm }}>
            <T variant="small" color={colors.muted}>You burn about</T>
            <T variant="display">{number(Math.round(burn.kcal / 10) * 10)}<T color={colors.muted} style={{ letterSpacing: 0 }}> kcal a day</T></T>
            <T color={colors.muted}>Give or take {number(Math.round(burn.give / 10) * 10)}. That’s everything: resting, walking, training and digesting.</T>
          </Card>
          <Sum burn={burn} />
          <Goals burn={burn.kcal} />
          <Card style={{ gap: space.sm }}>
            <T variant="heading">{Math.abs(burn.kcal - usual) < 75 ? 'The formula agrees' : `The formula says ${kcal(usual)}`}</T>
            <T color={colors.muted}>
              {Math.abs(burn.kcal - usual) < 75 ? 'Age, height, weight and gym days give nearly the same number for you.'
                : `From your age, height, weight and gym days. You really burn about ${kcal(Math.abs(burn.kcal - usual))} ${burn.kcal > usual ? 'more' : 'less'}${Math.abs(burn.kcal - usual) < burn.give ? ', though that’s within the margin of error' : ''}.`}
            </T>
          </Card>
          {history.length > 1 && (
            <Card style={{ gap: space.md }}>
              <T variant="heading">Over time</T>
              <TrendChart points={history} show={(v) => `${number(Math.round(v / 10) * 10)} kcal`} caption={(p) => `4 weeks to ${shortDate(p.at)}`} />
            </Card>
          )}
        </>
      )}
      <T variant="small" color={colors.muted}>
        A {weight.unit === 'kg' ? 'kilo' : 'pound'} of body weight holds about {number(weight.per(KCAL_PER_KG))} kcal. In the first two weeks of a new diet much of what you lose is water, so the number reads high. It’s an
        estimate, not medical advice.
      </T>
    </Screen>
  );
}

/** The whole calculation, so it can be checked by hand. */
function Sum({ burn }: { burn: Burn }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const weight = useWeight();
  const body = -burn.slope * KCAL_PER_KG;
  const moved = burn.slope * burn.days;
  const rows = [
    ['You ate', `${kcal(burn.eaten)} a day`, `Average of ${burn.foodDays} logged days`],
    [moved <= 0 ? 'Your weight fell' : 'Your weight rose', weight.fine(Math.abs(moved)), `Trend over ${burn.days} days`],
    [body >= 0 ? 'Energy from your body' : 'Energy stored', `${signed(body, kcal(Math.abs(body)))} a day`, `${weight.fine(Math.abs(moved))} × ${number(weight.per(KCAL_PER_KG))} kcal per ${weight.unit} ÷ ${burn.days} days`],
  ];
  return (
    <Card style={{ paddingVertical: space.sm }}>
      {rows.map(([label, value, detail], i) => (
        <View key={label} style={[styles.row, i > 0 && styles.divider]}>
          <View style={{ flex: 1 }}>
            <T variant="label">{label}</T>
            <T variant="small" color={colors.muted}>{detail}</T>
          </View>
          <T variant="label">{value}</T>
        </View>
      ))}
      <View style={[styles.row, styles.divider]}>
        <T variant="heading" style={{ flex: 1 }}>You burned</T>
        <T variant="heading">{kcal(burn.kcal)}</T>
      </View>
      {burn.partial > 0 && (
        <T variant="small" color={colors.muted} style={{ paddingBottom: space.md }}>
          {burn.partial === 1 ? 'One day was' : `${burn.partial} days were`} left out because very little food was logged.
        </T>
      )}
    </Card>
  );
}

function Goals({ burn }: { burn: number }) {
  const { colors } = useTheme();
  const profile = useStore((s) => s.profile);
  const goals = useStore((s) => s.foodGoals);
  const [saved, setSaved] = useState(false);
  const next = suggestFood({ ...profile, burn });
  const same = next.kcal === goals.kcal;
  return (
    <Card style={{ gap: space.md }}>
      <T variant="heading">{same ? 'Your food goal fits' : `Eat about ${number(next.kcal)} kcal a day`}</T>
      <T color={colors.muted}>
        {same ? `${number(goals.kcal)} kcal a day suits your goal to ${profile.goal.toLowerCase()}.` : `That suits your goal to ${profile.goal.toLowerCase()}. Your food goal is ${number(goals.kcal)} now.`}
      </T>
      {(!same || saved) && (
        <Button title={saved ? 'Saved' : 'Use this goal'} icon={saved ? 'checkmark' : undefined} disabled={saved && same} onPress={() => {
          success();
          saveFoodGoals(next);
          setSaved(true);
          void sync();
        }} />
      )}
    </Card>
  );
}

function Waiting({ missing, usual }: { missing: Missing; usual: number }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const rows = [
    ['Days with food logged', missing.foodDays], ['Weigh-ins', missing.weighIns], ['Days from first to last weigh-in', missing.days],
  ] as const;
  return (
    <>
      <Card style={{ gap: space.lg }}>
        <View style={{ gap: space.xs }}>
          <T variant="heading">Finding your number</T>
          <T color={colors.muted}>Log your food and weight for two weeks. What you eat, set against how your weight moves, shows what you really burn.</T>
        </View>
        {rows.map(([label, { have, need }]) => (
          <View key={label} style={{ gap: space.xs }} accessible accessibilityLabel={`${label}: ${Math.min(have, need)} of ${need}`}>
            <View style={styles.header}>
              <T style={{ flex: 1 }}>{label}</T>
              <T variant="label">{Math.min(have, need)} of {need}</T>
            </View>
            <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(have / need, 1) * 100}%` }]} /></View>
          </View>
        ))}
      </Card>
      <Button title="Log food" icon="restaurant" onPress={() => router.navigate('/food')} />
      <Button title="Log weight" icon="scale-outline" bg={colors.surface} onPress={() => router.push('/weight')} />
      <T color={colors.muted}>Until then, the usual formula puts you at about {kcal(usual)} a day.</T>
    </>
  );
}

function Odd({ burn }: { burn: Burn }) {
  return (
    <Card style={{ gap: space.sm }}>
      <T variant="heading">These numbers don’t add up</T>
      <T>
        {burn.odd === 'low' ? `Your logs come to ${kcal(burn.kcal)} a day, which is less than a body your size uses at rest. Some food is probably missing from the log, such as oil, drinks or snacks.`
          : `Your logs come to ${kcal(burn.kcal)} a day, which is more than almost anyone burns. Check your weigh-ins for a typing mistake.`}
      </T>
      <Button title={burn.odd === 'low' ? 'Check food' : 'Check weigh-ins'} onPress={() => (burn.odd === 'low' ? router.navigate('/food') : router.push('/weigh-ins'))} style={{ marginTop: space.sm }} />
    </Card>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: space.md, paddingVertical: space.sm },
  divider: { borderTopWidth: 1, borderTopColor: colors.bg },
  track: { height: 12, borderRadius: radius.pill, backgroundColor: colors.bg, overflow: 'hidden' },
  fill: { height: 12, borderRadius: radius.pill, backgroundColor: colors.accent },
}));
