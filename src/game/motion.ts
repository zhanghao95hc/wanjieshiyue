import type { PlaybackCue, PlaybackStep } from './playback';
import { abilityFor } from './career-arts';
import type { Unit } from './types';

export function usesProjectile(u: Unit, mode: PlaybackCue['mode']) {
  const skill = abilityFor(u, mode ?? 'attack');
  return u.magic || (skill?.kind === 'damage' ? skill.range[1] > 1 : u.range[1] > 1);
}

export const saturate = (v: number) => Math.max(0, Math.min(1, v));
// Zero velocity and acceleration at both ends: camera and body settle gently.
export const cinematicEase = (v: number) => { const t = saturate(v); return t*t*t*(t*(t*6-15)+10); };
export function shotWeight(cue: PlaybackCue): number {
  return cue.kind === 'camera-in' ? cinematicEase(cue.progress) : cue.kind === 'camera-out' ? 1-cinematicEase(cue.progress) : 1;
}
export function actionTiming(step: PlaybackStep) {
  const u = step.before.units.find(u => u.id === step.actor);
  if (step.kind === 'strike') {
    if (u?.magic) return { duration: 1880, impact: .64 };
    if (u && usesProjectile(u, step.mode)) return { duration: 1540, impact: .6 };
    return { duration: step.mode === 'skill' || step.mode === 'art' ? 1740 : 1320, impact: .53 };
  }
  return step.kind === 'heal' ? { duration: 1650, impact: .58 } : { duration: step.duration, impact: step.impact };
}

// The four- and six-cel sheets have different lead-ins but share release,
// contact and recovery. No animation depends on the display's frame rate.
export function releaseTime(cue: PlaybackStep) {
  const u = cue.before.units.find(unit => unit.id === cue.actor);
  const cast = cue.kind !== 'strike' || (u && usesProjectile(u, cue.mode));
  return cue.impact * (cast ? .5 : .86);
}

export function attackPose(cue: PlaybackCue) {
  const p = cue.progress, release = releaseTime(cue);
  if (p < release * .55) return 0;
  if (p < release) return 1;
  return p < cue.impact + (1 - cue.impact) * .34 ? 2 : 3;
}

export function flatAttackPose(cue: PlaybackCue) {
  const p = cue.progress, release = releaseTime(cue);
  if (p < release * .34) return 0;
  if (p < release * .74) return 1;
  if (p < release) return 2;
  const recovery = (p - cue.impact) / Math.max(.01, 1 - cue.impact);
  return recovery < .22 ? 3 : recovery < .6 ? 4 : 5;
}

export function strikeTravel(cue: PlaybackCue): number {
  const prep = cue.progress / Math.max(.01, cue.impact);
  if (prep <= 0) return 0;
  if (prep < .65) return -.23 * cinematicEase(prep / .65);
  if (prep < 1) return -.23 + 1.23 * cinematicEase((prep - .65) / .35);
  const recovery = (cue.progress - cue.impact) / Math.max(.01, 1 - cue.impact);
  return 1 - cinematicEase((recovery - .12) / .8);
}

// Signed displacement in world metres. Both boards use two metres per cell.
export function actorAdvance(cue: PlaybackCue) {
  if (cue.actor === cue.target || (cue.kind !== 'strike' && cue.kind !== 'heal')) return 0;
  const u = cue.before.units.find(unit => unit.id === cue.actor);
  if (!u) return 0;
  if (cue.kind === 'strike' && !usesProjectile(u, cue.mode)) {
    return strikeTravel(cue) * (cue.mode === 'skill' || cue.mode === 'art' ? .56 : .43);
  }
  const phase = cue.progress / releaseTime(cue);
  const t = (cue.progress - cue.impact) / (1 - cue.impact);
  if (u.magic || cue.kind === 'heal') {
    return .13 * cinematicEase(phase) * (1 - cinematicEase(t / .85));
  }
  // Set the leading foot before the release, then absorb the kick.
  return .08 * cinematicEase(phase) - .19 * cinematicEase((phase - 1) / .24)
    + .11 * cinematicEase((phase - 1.24) / 1.36);
}

export function reaction(cue: PlaybackCue) {
  const t = saturate((cue.progress - cue.impact) / Math.max(.01, 1 - cue.impact));
  if (cue.hit === false) {
    const dodge = cinematicEase((cue.progress - cue.impact * .69) / Math.max(.01, cue.impact * .31));
    return { t, offset: .58 * dodge * (1 - cinematicEase((t - .12) / .72)), frame: 16 };
  }
  const force = cue.amount === 0 ? .09 : cue.critical ? .33 : .22;
  const offset = force * (1 - (1 - saturate(t / .26)) ** 3) * (1 - cinematicEase((t - .28) / .61));
  const down = cue.after.units.some(u => u.id === cue.target && u.hp <= 0);
  return { t, offset, frame: t < .27 ? 17 : t < .69 || down ? 18 : 16 };
}

export function effectFrame(cue: PlaybackCue, projectile: boolean) {
  const release = cue.impact * .5;
  if (projectile && cue.progress < cue.impact)
    return Math.min(2, Math.floor(saturate((cue.progress - release) / (cue.impact - release)) * 3));
  const t = (cue.progress - cue.impact) / (1 - cue.impact);
  return t < .19 ? 3 : t < .49 ? 4 : 5;
}
export function impactPause(step: PlaybackStep, reduced: boolean) {
  return !reduced && step.kind==='strike' && step.hit!==false ? step.critical?115:65 : 0;
}
