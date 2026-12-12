import { HEROES } from './data';
import type { Career, Mode, Skill, Unit } from './types';

type Ability = Skill & { aim?: number; shield?: number };

// Art strength and charges come from the equipped career. Personal skill
// training and the tactician's range bonus do not apply a second time here.
export const CAREER_ARTS: Record<Career, Ability> = {
  ranger: {
    name: '缚足',
    kind: 'damage',
    range: [1, 2],
    uses: 1,
    bonus: 2,
    effect: 'root',
    description: '威力+2，命中定身',
  },
  windrider: {
    name: '踏风封路',
    kind: 'damage',
    range: [1, 3],
    uses: 1,
    bonus: 3,
    effect: 'root',
    tactic: 'brace',
    description: '威力+3，命中定身，自身护盾至少6',
  },
  warden: {
    name: '护阵',
    kind: 'heal',
    range: [0, 1],
    uses: 1,
    bonus: 4,
    effect: 'shield',
    shield: 6,
    description: '恢复4，护盾至少6',
  },
  marshal: {
    name: '众志成城',
    kind: 'heal',
    range: [0, 2],
    uses: 1,
    bonus: 6,
    effect: 'shield',
    shield: 8,
    tactic: 'pulse',
    description: '恢复6，护盾至少8，目标相邻友军恢复5',
  },
  duelist: {
    name: '破势',
    kind: 'damage',
    range: [1, 1],
    uses: 1,
    bonus: 3,
    aim: 10,
    effect: 'break',
    description: '威力+3，命中+10，命中后物防−4',
  },
  fencer: {
    name: '回锋',
    kind: 'damage',
    range: [1, 1],
    uses: 1,
    bonus: 4,
    aim: 15,
    effect: 'break',
    tactic: 'siphon',
    description: '威力+4，命中+15，命中后物防−4，汲取至多8生命',
  },
  scholar: {
    name: '扰阵',
    kind: 'damage',
    range: [2, 3],
    uses: 1,
    bonus: 1,
    effect: 'disarm',
    description: '威力+1，命中缴械，术师免疫缴械',
  },
  tactician: {
    name: '封阵',
    kind: 'damage',
    range: [2, 4],
    uses: 1,
    bonus: 2,
    effect: 'disarm',
    tactic: 'splash',
    description: '威力+2，命中缴械，术师免疫缴械，波及相邻敌军4点',
  },
};

export function abilityFor(unit: Unit, mode: Mode): Ability | undefined {
  if (!unit.hero) return;
  if (mode === 'skill') return HEROES[unit.hero].signature;
  if (mode === 'art' && unit.career) return CAREER_ARTS[unit.career];
}

// 0.10 battles stored the career but had no independent art charge.
export function artUses(unit: Unit): number {
  const art = abilityFor(unit, 'art');
  return art ? (unit.artUses ?? art.uses) : 0;
}

export const isAid = (unit: Unit, mode: Mode) => abilityFor(unit, mode)?.kind === 'heal';
const abilityCost = (magic: boolean, healing: boolean) => (healing ? 0 : magic ? 1 : 3);
export const equipmentCost = (unit: Unit, mode: Mode) =>
  mode === 'attack' ? 1 : abilityCost(unit.magic, isAid(unit, mode));

export function artCost(career: Career, magic: boolean) {
  const cost = abilityCost(magic, CAREER_ARTS[career].kind === 'heal');
  return cost ? (magic ? '术式−' : '耐久−') + cost : '不耗装备';
}

export function artRange(career: Career) {
  const {
    range: [min, max],
    kind,
  } = CAREER_ARTS[career];
  return (min === max ? min : min + '–' + max) + '格' + (kind === 'heal' ? ' · 自身或友军' : ' · 敌军');
}

export function artSummary(career: Career, magic: boolean) {
  const art = CAREER_ARTS[career];
  return [artRange(career), art.description, '每战' + art.uses + '次', artCost(career, magic)].join(' · ');
}

export function hitStatus(effect: Skill['effect'], target: Unit) {
  if (target.hp <= 0) return '';
  switch (effect) {
    case 'break':
      return '破甲';
    case 'disarm':
      return target.magic ? '免疫缴械' : '缴械';
    case 'root':
      return '定身';
    case 'burn':
      return '灼烧';
    default:
      return '';
  }
}
