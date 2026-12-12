import type { PlaybackCue, PlaybackStep } from './playback';
import { abilityFor } from './career-arts';
import type { Unit } from './types';

export function usesProjectile(u: Unit, mode: PlaybackCue['mode']) {
  if (mode === 'art') return u.magic || u.range[0] > 1 || (abilityFor(u,mode)?.range[1] ?? 1) > 1;
  if (mode === 'skill' && u.hero && ['ganning','freyr','cangjing','chiqian'].includes(u.hero)) return false;
  return u.magic || u.range[0] > 1 || (mode === 'skill' && u.hero !== 'zhao' && u.hero !== 'guanyu');
}

export const saturate = (v: number) => Math.max(0, Math.min(1, v));
// Zero velocity and acceleration at both ends: camera and body settle gently.
export const cinematicEase = (v: number) => { const t = saturate(v); return t*t*t*(t*(t*6-15)+10); };
export function shotWeight(cue: PlaybackCue): number {
  return cue.kind === 'camera-in' ? cinematicEase(cue.progress) : cue.kind === 'camera-out' ? 1-cinematicEase(cue.progress) : 1;
}
export function actionTiming(step: PlaybackStep) {
  const u=step.before.units.find(u=>u.id===step.actor);
  if(step.kind==='strike') return u?.magic ? {duration:2050,impact:.64} : u && (u.range[0]>1 || (step.mode==='art' && usesProjectile(u,step.mode))) ? {duration:1700,impact:.6} : {duration:step.mode==='skill'||step.mode==='art'?2100:1550,impact:.53};
  return {duration:step.kind==='heal'?1900:step.duration,impact:step.kind==='heal'?.58:step.impact};
}
export function attackPose(cue: PlaybackCue): number {
  const p=cue.progress, hit=cue.impact;
  const u=cue.before.units.find(u=>u.id===cue.actor);
  const release=cue.kind==='heal'||(u && usesProjectile(u,cue.mode)) ? hit*.5 : hit*.86;
  return p<hit*.36?0:p<release?1:p<hit+.17?2:3;
}
export function strikeTravel(cue: PlaybackCue): number {
  const p=cue.progress, hit=cue.impact;
  if(p<hit*.5)return 0;
  return p<hit ? cinematicEase((p-hit*.5)/(hit*.5)) : 1-cinematicEase((p-hit)/Math.max(.01,1-hit));
}
export function reaction(cue: PlaybackCue) {
  const t=saturate((cue.progress-cue.impact)/Math.max(.01,1-cue.impact));
  return {t, offset:Math.sin(Math.PI*t)*(cue.hit===false?.65:cue.critical?.38:.22), frame:t<.3?17:t<.65?18:16};
}
export function effectFrame(cue: PlaybackCue, projectile: boolean) {
  const release=cue.impact*.5;
  if(projectile && cue.progress<cue.impact) return Math.min(2,Math.floor(saturate((cue.progress-release)/(cue.impact-release))*3));
  return Math.min(5,3+Math.floor(saturate((cue.progress-cue.impact)/(1-cue.impact))*3));
}
export function impactPause(step: PlaybackStep, reduced: boolean) {
  return !reduced && step.kind==='strike' && step.hit!==false ? step.critical?115:65 : 0;
}
