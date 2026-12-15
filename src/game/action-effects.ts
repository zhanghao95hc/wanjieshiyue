import { BATTLEFIELDS } from './battlefield';
import { combatStyle } from './combat-style';
import { actorAdvance, cinematicEase, effectFrame, reaction, releaseTime, saturate, usesProjectile } from './motion';
import type { PlaybackCue } from './playback';
import type { Battle, Point } from './types';

export interface InkAnchor extends Point { height: number }
export type InkLayout = ReturnType<typeof actionLayout>;
export function hasActionEffect(cue: PlaybackCue | null): cue is PlaybackCue {
  return !!cue?.effect && cue.kind !== 'camera-in' && cue.kind !== 'camera-out';
}

// All positions are in projected pixels, relative to the illustrated feet.
// A path is sampled backwards as well as forwards to draw its tapered wake.
export function actionLayout(cue: PlaybackCue, from: InkAnchor, to: InkAnchor, reduced: boolean) {
  const actor = cue.before.units.find(u => u.id === cue.actor);
  const style = reduced ? undefined : combatStyle(cue);
  const ground = cue.effect === 'root';
  const strike = cue.kind === 'strike';
  const support = cue.kind === 'heal';
  const projectile = !!(strike && !ground && actor && usesProjectile(actor, cue.mode));
  const phase = cue.progress, hit = cue.impact, release = releaseTime(cue);
  const flight = saturate((phase - release) / Math.max(.01, hit - release));
  const age = saturate((phase - hit) / Math.max(.01, 1 - hit));
  const charge = saturate(phase / Math.max(.01, release));
  const h = to.height;
  const centre = { x: to.x, y: to.y - h * (ground ? .09 : style?.motif === 'pierce' ? .55 : .42) };
  // The painted release hand sits higher than the centre of the impact.
  const wrist = from.y - from.height * (style && actor?.hero === 'nezha' ? .61 :
    style && actor?.hero === 'liang' ? .63 : style && actor?.hero === 'zhao' ? .55 : projectile ? .65 : .55);
  const dx = centre.x - from.x, dy = centre.y - wrist;
  const distance = Math.max(1, Math.hypot(dx, dy));
  const lead = Math.min(from.height * .32, distance * .4);
  const hand = { x: from.x + dx / distance * lead, y: wrist + dy / distance * lead * (projectile ? .08 : 1) };
  const loft = Math.min(h * (cue.effect === 'arrow' ? .23 : .09), distance * .135) * Math.abs(dx / distance);
  function path(t: number) {
    return { x: hand.x + (centre.x - hand.x) * t, y: hand.y + (centre.y - hand.y) * t - loft * 4 * t * (1 - t) };
  }

  const inFlight = projectile && phase < hit;
  const point = inFlight ? path(flight) : centre;
  const side = dx < 0 ? -1 : 1;
  // Flight artwork is painted at a slight incline, burst cels face forward.
  const tilt = cue.effect === 'arrow' ? .26 : cue.effect === 'fire' ? .4 : 0;
  const angle = inFlight ? Math.atan2(centre.y - hand.y - loft * 4 * (1 - 2 * flight),
    Math.abs(centre.x - hand.x)) + tilt : 0;
  const start = reduced ? hit : projectile ? release : strike || cue.kind === 'damage' ? hit : Math.min(hit, .18);
  const visible = phase >= start && phase < 1 && !(cue.hit === false && phase >= hit);
  const frame = reduced ? 3 : strike || cue.kind === 'damage' ? effectFrame(cue, projectile)
    : phase < hit ? Math.floor(3 * saturate((phase - start) / Math.max(.01, hit - start)))
    : 3 + Math.min(2, Math.floor(age * 3));
  const size = cue.effect === 'potion' ? .57 : inFlight ? .58 : ground ? 1.1 :
    cue.critical ? 1.16 : support ? .94 : .87;
  const bloom = reduced ? 1 : inFlight ? .8 + .2 * flight : phase < hit ? .7 + .3 * charge
    : 1 + .15 * Math.sin(Math.PI * saturate(age / .48));
  const opacity = reduced ? .8 : inFlight ? cinematicEase(flight * 4)
    : 1 - cinematicEase((age - .4) / .55);
  // Bespoke strokes take over the flight. Keep the illustrated contact cel
  // as a small core, so the stock slash does not obscure the motif.
  const sprite = { visible: visible && (!style || !inFlight), point,
    size: h * size * bloom * (style ? .63 : 1), frame, side, angle,
    opacity: opacity * (style ? .52 : support ? .82 : 1) };
  const thrust = !projectile && !ground && strike && !actor?.magic &&
    (cue.mode === 'attack' || !cue.mode) && /枪|矛|刺/.test(actor?.weapon ?? '');
  return { cue, style, from, to, centre, hand, path, flight, age, charge, release, side, ground,
    projectile, thrust, strike, support, sprite, reduced };
}

export function flatActionLayout(battle: Battle, cue: PlaybackCue, reduced: boolean) {
  const actor = battle.units.find(u => u.id === cue.actor);
  const point = cue.point ?? battle.units.find(u => u.id === cue.target) ?? actor;
  if (!point) return;
  const map = BATTLEFIELDS[battle.mission];
  const dx = point.x - (actor?.x ?? point.x), dy = point.y - (actor?.y ?? point.y);
  const scale = reduced ? 0 : map.cellSize / (2 * Math.max(1, Math.hypot(dx, dy)));
  const split = !reduced && cue.duel && !dx ? Math.sign(dy) * map.tokenSize * .23 : 0;
  const anchor = (unit: Point, travel: number, shift: number) => ({
    x: map.columns[0] + (unit.x + .5) * map.cellSize + dx * travel * scale + shift,
    y: map.rows[0] + (unit.y + .5) * map.cellSize + dy * travel * scale,
    height: map.tokenSize * 1.3,
  });
  const recoil = cue.kind === 'strike' && cue.hit !== false ? reaction(cue).offset : 0;
  return actionLayout(cue, anchor(actor ?? point, actorAdvance(cue), -split), anchor(point, recoil, split), reduced);
}
