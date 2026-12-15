import type { MissionId, Unit } from './types';
import type { PlaybackCue } from './playback';
import { actorAdvance, actorLift, cinematicEase, reaction, shotWeight } from './motion';

export function horizonUrl(mission: MissionId) {
  const district = mission === 'foundry' ? 'salt' : mission === 'kiln' ? 'frost' : mission === 'beacon' ? 'beacon' : 'vale';
  return '/assets/spatial/horizon-' + district + '.webp';
}


export const groundUrl = '/assets/folio/duel-ground.webp';
export function groundRow(mission: MissionId) {
  if (mission === 'beacon' || mission === 'bridge') return 1;
  if (mission === 'foundry') return 2;
  return mission === 'kiln' ? 3 : 0;
}

// All coordinates (including projected ink anchors) are in viewport pixels.
// Keep the initial left/right sides for follow-ups, counters and the exit.
export function stageActor(u: Unit, cue: PlaybackCue, width: number, height: number) {
  const left = u.id === cue.duel?.left, side = left ? 1 : -1;
  const other = cue.before.units.find(v => v.id === (left ? cue.duel?.right : cue.duel?.left));
  const gap = other ? Math.abs(other.x - u.x) + Math.abs(other.y - u.y) : 0;
  const focus = shotWeight(cue);
  const size = Math.min(height * .414, width * .235) * (.92 + .08 * focus);
  const spread = gap ? Math.min(width * .242, size * (.74 + Math.min(3, gap - 1) * .23)) : 0;
  const attack = cue.actor === u.id;
  const hit = cue.target === u.id && (cue.kind === 'strike' || cue.kind === 'damage');
  const fall = cue.kind === 'down' && cue.target === u.id;
  const impact = hit ? reaction(cue) : undefined;
  const advance = attack ? actorAdvance(cue) : 0;
  const raise = attack ? actorLift(cue) : 0;
  const feet = height * .715;
  const x = width / 2 - side * spread + side * advance * size / 2.24;
  const dodge = cue.hit === false ? (impact?.offset ?? 0) : 0;
  const offset = (impact?.offset ?? 0) * size / 2.24;
  const down = !u.hp && !hit && !fall;
  return {
    side, size, feet, x: x - side * offset, y: feet - (raise + dodge * .23) * size / 2.24,
    anchor: { x: cue.hit === false ? x : x - side * offset, y: feet - raise * size / 2.24, height: size },
    opacity: down ? 0 : fall ? 1 - cinematicEase((cue.progress - .56) / .4) : 1,
    flash: hit && cue.hit !== false && cue.progress >= cue.impact ?
      (1 - cinematicEase((cue.progress - cue.impact) * cue.duration / 155)) * (cue.critical ? .62 : .38) : 0,
  };
}
