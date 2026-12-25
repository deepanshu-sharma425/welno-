// How far each exercise moves the weight and the body, for working out what lifting costs. Pure, so it can be tested in Node.
import type { Exertion } from './training.ts';

/**
 * Upward travel in one rep, as a share of the person's height: of the weight, and of their whole body.
 * A push-up lifts about two thirds of the body a fifth of its height, so `body` is 0.13.
 * `small` marks short movements, which cost about twice as much for the work they do.
 */
export type Move = { bar: number; body: number; small?: boolean };
const move = (bar: number, body: number, small?: boolean): Move => ({ bar, body, small });

/** First match wins, so special cases come before the plain words they contain. */
const moves: [RegExp, Move][] = [
  // Ankles, shoulders, wrists and neck
  [/shrug|scapular/i, move(0.068, 0.007, true)],
  [/calf press|seated calf|seated one-leg calf/i, move(0.065, 0.005, true)], [/calf|balance board/i, move(0.065, 0.058, true)],
  [/wrist|finger|pinch|hand squeeze|pronation|supination|neck (resistance|exercise)|isometric|^(cable )?(in|ex)ternal rotation|car drivers|pallof/i, move(0.06, 0.003, true)],
  // Whole-body lifts
  [/clean and (jerk|press)/i, move(1.05, 0.25)], [/turkish/i, move(0.7, 0.5)], [/thruster/i, move(0.6, 0.2)],
  [/snatch deadlift|clean deadlift/i, move(0.33, 0.15)], [/(snatch|clean|high) pull\b/i, move(0.5, 0.15)],
  [/snatch balance|jerk balance|overhead (kettlebell )?squat|squat jerk/i, move(0.3, 0.22)], [/snatch/i, move(1, 0.25)],
  [/jerk dip/i, move(0.12, 0.1)], [/jerk|push press/i, move(0.4, 0.1)], [/clean(?! grip)/i, move(0.65, 0.2)],
  [/swing/i, move(0.4, 0.15)], [/tire flip|atlas|keg|sandbag|log lift|circus/i, move(0.6, 0.2)],
  [/throw|slam|chest pass|chest push|return push/i, move(0.5, 0.08)],
  // Jumps
  [/push.?up depth|plyo|drop push/i, move(0.25, 0.18)], [/jump|\bhops?\b|bound|leap|skip|sprint|shuffle|power stairs/i, move(0.25, 0.3)],
  [/mountain climber|crawl|butt kick|quick step|wall drill|claw|monster walk|start technique/i, move(0.05, 0.06)],
  // Moving your own body with the arms
  [/muscle up/i, move(0.45, 0.4)], [/assisted pull/i, move(0, 0.17)], [/pull.?ups?\b|chin-?ups?\b|chins\b|grip chin|rope climb/i, move(0.3, 0.28)],
  [/handstand/i, move(0.2, 0.19)], [/incline push-up/i, move(0.2, 0.1)], [/push.?ups?\b/i, move(0.2, 0.13)],
  [/bench dip/i, move(0.17, 0.1)], [/dip machine/i, move(0.2, 0)], [/\bdips?\b/i, move(0.2, 0.19)],
  [/inverted row|suspended row|bodyweight mid row|body-up|body tricep|bodyweight flyes|london/i, move(0.2, 0.12)],
  [/step.?ups?\b/i, move(0.23, 0.2)],
  // Core
  [/sit.?up|jackknife|cocoons|otis/i, move(0.2, 0.07)], [/leg raise|knee raise|hanging pike|knee\/hip raise|leg lift|bottoms up/i, move(0.2, 0.07)],
  [/roll.?out|ab roller|fallout/i, move(0.1, 0.1)], [/crunch|butt-ups|leg pull-in|ball pull-in|leg tucks|heel touchers|elbow to knee|dead bug|air bike|flutter/i, move(0.15, 0.035)],
  // Hips
  [/hip thrust|bridge|butt lift|hip lift|hip raise/i, move(0.13, 0.08)], [/rack pull/i, move(0.18, 0.08)],
  [/romanian|stiff.leg|stiff legs|good morning|one-legged deadlift|pull through/i, move(0.28, 0.13)], [/deadlift/i, move(0.33, 0.15)],
  [/hyperextension|glute.?ham|hamstring slides|manual hamstring/i, move(0.25, 0.12)],
  // Legs
  [/leg press|lying machine squat/i, move(0.19, 0.01)], [/^(narrow stance )?hack squat/i, move(0.22, 0.14)],
  [/lunge|split squat/i, move(0.22, 0.16)], [/squat|conan/i, move(0.27, 0.2)],
  [/leg (extension|curl)|hamstring curl|adduct|abduct|hip (extension|flexion|adduction)|glute kickback|cable kickback/i, move(0.2, 0.012)],
  // Arms and shoulders
  [/pull-?over|straight-arm pull/i, move(0.35, 0.015)], [/pulldown|pulley row|high row/i, move(0.32, 0.015)],
  [/raise|lateral|fly|pull apart|iron cross|crucifix|crossover|cross over|worlds|partials|butterfly/i, move(0.3, 0.015)],
  [/curl/i, move(0.25, 0.01)], [/tricep|skull|pushdown|kickback/i, move(0.25, 0.01)], [/\brows?\b|face pull|bench pull/i, move(0.24, 0.012)],
  [/bench press|floor press|board press|chest press|neck press|pin press|close-grip.*press|decline.*press|incline.*press|guillotine|svend/i, move(0.26, 0.012)],
  [/press|jammer|halo/i, move(0.33, 0.02)],
];
/** For anything a name doesn't give away, by the muscle that does most. */
const byMuscle = (e: Exertion): Move =>
  e.primary.some((m) => m === 'quadriceps' || m === 'gluteal' || m === 'hamstring' || m === 'lower-back') ? move(0.25, 0.12)
    : e.primary.includes('abs') ? move(0.2, 0.04) : move(0.25, 0.015);

export const moveOf = (e: Exertion): Move => moves.find(([name]) => name.test(e.name))?.[1] ?? byMuscle(e);

const oneSided = /one.?arm|single.?arm|one.?leg|single.?leg|pistol|concentration/i;
const pairs = /dumbbell|\bdb\b|hammer curl|deltoid raise|side lateral|rear delt raise|around the worlds|cuban|^external rotation$|iron cross$|inner.biceps|power partials|reverse flyes|see-saw|spell caster|tate press|zottman|middle back shrug|(double|two|two-arm) kettlebell/i;
const single = /pullover|goblet|plie|^single|side bend|^standing dumbbell triceps|(on|off of) a dumbbell|cable|pulley|with bands|barbell/i;
/** Whether the weight logged is one of a pair, held in each hand. */
export const isPair = (name: string) => pairs.test(name) && !single.test(name) && !oneSided.test(name);

/** Work in joules for one rep, both sides included when each arm or leg takes its turn. */
export function repWork(e: Exertion, kg: number, person: { kg: number; cm: number }): number {
  const { bar, body } = moveOf(e);
  const each = 9.81 * (person.cm / 100) * (kg * (isPair(e.name) ? 2 : 1) * bar + person.kg * body);
  return oneSided.test(e.name) ? each * 2 : each;
}
