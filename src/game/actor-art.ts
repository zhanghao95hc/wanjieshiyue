import type { PortraitId, Unit } from './types';
import type { PlaybackCue } from './playback';

// Keep the saved rules identity independent of art revisions. Legacy battles
// and each of their checkpoints resolve to the same new sheet by unit ID.
const principalArt = {
  e5: 'oracle',
  courier: 'courier',
  'keeper-north': 'north',
  'keeper-south': 'south',
  overseer: 'foreman',
} as const;
export type Principal = (typeof principalArt)[keyof typeof principalArt];
export type Artwork = PortraitId | Principal;

export function principal(unit: Pick<Unit, 'id' | 'side'>): Principal | undefined {
  return unit.side === 'enemy' && Object.hasOwn(principalArt, unit.id)
    ? principalArt[unit.id as keyof typeof principalArt]
    : undefined;
}
export const isPrincipal = (id: string): id is Principal =>
  Object.values(principalArt).some((value) => value === id);
export const actorArt = (unit: Pick<Unit, 'id' | 'portrait' | 'side'>): Artwork =>
  principal(unit) ?? unit.portrait;
// The mechanical archetype of an old save can still be a generic foot soldier.
export function equipmentLabel(unit: Pick<Unit, 'id' | 'side' | 'weapon'>) {
  switch (principal(unit)) {
    case 'south': return '执钥重盾';
    case 'foreman': return '检修重锤';
    case 'north': return '潮汐术式';
    case 'oracle': return '归零秘典';
    default: return unit.weapon;
  }
}
const revisedHeroes = ['guanyu', 'huang', 'lingcao'];
export const isPaintedActor = (id: string) => isPrincipal(id) || revisedHeroes.includes(id);
export const actorSheet = (id: string) => `/assets/actors-v10/${id}.webp`;
export const actorBust = (id: Principal) => `/assets/actors-v10/${id}-bust.webp`;

// Each pose is its own illustration. Contact, release and recovery are keyed to
// the resolved hit, so speeding up the player never changes the frame order.
export function paintedPose(id: string, art: string, cue: PlaybackCue | null) {
  if (!cue) return 0;
  const { progress: p, impact: hit } = cue;
  if (cue.target === id) {
    if (cue.kind === 'down') return 7;
    if ((cue.kind === 'strike' || cue.kind === 'damage') && cue.hit !== false && p >= hit && p < hit + 0.25)
      return 3;
  }
  if (cue.actor !== id) return 0;
  if (cue.kind === 'move') {
    if (p >= 0.94) return 0;
    const pace = Math.floor((p * cue.duration) / 90) % 4;
    return [1, 0, 2, 0][pace];
  }
  if (!['strike', 'heal', 'interact'].includes(cue.kind) || p < 0.07 || p >= 0.94) return 0;
  const ranged = art === 'huang' || art === 'courier';
  const caster = art === 'oracle' || art === 'north' || cue.kind !== 'strike';
  const release = ranged ? 0.24 : caster ? 0.45 : 0.83;
  if (p < hit * release) return 4;
  if (p < (ranged ? hit * 0.53 : hit + (caster ? 0.09 : 0.12))) return 5;
  return 6;
}
