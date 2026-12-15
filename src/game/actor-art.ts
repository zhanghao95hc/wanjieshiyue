import { isHarborHero } from './harbor-crews';
import { isRecruit } from './company';
import type { PortraitId, Unit } from './types';
import type { PlaybackCue } from './playback';
import { cadence } from './combat-style';

// Keep the saved rules identity independent of art revisions. Legacy battles
// and each of their checkpoints resolve to the same new sheet by unit ID.
const principalArt = {
  e5: 'oracle',
  courier: 'courier',
  'keeper-north': 'north',
  'keeper-south': 'south',
  overseer: 'foreman',
  fogmaster: 'fogmaster',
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
    case 'south':
      return '执钥重盾';
    case 'foreman':
      return '检修重锤';
    case 'north':
      return '潮汐术式';
    case 'fogmaster':
      return '雾港航灯';
    case 'oracle':
      return '归零秘典';
    default:
      return unit.weapon;
  }
}
const legacySheets = new Set(['guanyu', 'huang', 'lingcao']);
const sheetDir = (id: string) =>
  isHarborHero(id)
    ? '/assets/actors-v12'
    : id === 'fogmaster' || (isRecruit(id) && !legacySheets.has(id))
      ? '/assets/actors-v11'
      : '/assets/actors-v10';

export const isPaintedActor = (id: string) => isPrincipal(id) || isRecruit(id);
export const actorSheet = (id: string) => `${sheetDir(id)}/${id}.webp`;
export const actorBust = (id: Principal) => `${sheetDir(id)}/${id}-bust.webp`;

// Each pose is its own illustration. Contact, release and recovery are keyed to
// the resolved hit, so speeding up the player never changes the frame order.
export function paintedPose(id: string, art: string, cue: PlaybackCue | null) {
  if (!cue || cue.secondary) return 0;
  const { progress: p, impact: hit } = cue;
  if (cue.target === id) {
    if (cue.kind === 'down') return 7;
    if ((cue.kind === 'strike' || cue.kind === 'damage') && cue.hit !== false && p >= hit &&
      (p < hit + 0.25 || cue.after.units.some(u => u.id === id && u.hp <= 0)))
      return 3;
  }
  if (cue.actor !== id) return 0;
  if (cue.kind === 'move') {
    if (p >= 0.94) return 0;
    const pace = Math.floor((p * cue.duration) / 90) % 4;
    return [1, 0, 2, 0][pace];
  }
  if (!['strike', 'heal', 'interact'].includes(cue.kind) || p < 0.07 || p >= 0.94) return 0;
  const beat = cadence(cue);
  if (beat) {
    const release = hit * beat.release;
    // Bows show a taut string in cel 5. Heavy overhead strikes land in cel 6.
    if (cue.kind === 'strike' && ['huang','clint','skadi','sun','cenfeng','sam','alu','yueying'].includes(art))
      return p < release * .53 ? 4 : p < release ? 5 : 6;
    if (cue.kind === 'strike' && ['thor','guyan','tianhua'].includes(art))
      return p < release * .82 ? 4 : p < hit ? 5 : 6;
    return p < release ? 4 : p < hit + (1 - hit) * .24 ? 5 : 6;
  }
  // The illustrated hammer completes its swing in cel 6.
  if (art === 'thor' && cue.kind === 'strike') return p < hit * 0.56 ? 4 : p < hit ? 5 : 6;
  // Bow sheets show tension in cel 5 and the empty string in cel 6.
  // The other ranged sheets draw the launch in cel 5 itself.
  const bow = ['huang', 'courier', 'clint', 'skadi', 'sun', 'cenfeng', 'sam'].includes(art);
  if (bow && cue.kind === 'strike') return p < hit * .24 ? 4 : p < hit * .5 ? 5 : 6;
  if (['alu', 'janet', 'yinsuo', 'yueying'].includes(art) && cue.kind === 'strike')
    return p < hit * .43 ? 4 : p < hit * .86 ? 5 : 6;
  const caster = cue.before.units.some(u => u.id === id && (u.magic || u.range[1] > 1)) ||
    [
      'oracle',
      'leizhen',
      'liang',
      'hermione',
      'north',
      'neville',
      'eir',
      'ron',
      'luna',
      'shuodeng',
      'ginny',
      'jiang',
      'fogmaster',
      'sangyu',
      'lio',
      'zhouyu',
      'longji',
      'kira',
      'freya',
      'moran',
      'yunxiao',
    ].includes(art) || cue.kind !== 'strike';
  const release = caster ? 0.45 : 0.83;
  if (p < hit * release) return 4;
  if (p < hit + (caster ? 0.09 : 0.12)) return 5;
  return 6;
}
