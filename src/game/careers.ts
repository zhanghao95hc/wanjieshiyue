import { companyChapter } from './company';
import type { Campaign, Career, HeroId } from './types';

export const promotionChapter = 3;
export const promotionLevel = 3;

const base = { move: 0, accuracy: 0, hp: 0, def: 0, res: 0, speed: 0, crit: 0, uses: 0, reach: 0 };
type Bonuses = typeof base;

// Each option holds its total change from the hero's original class. Switching
// or promoting always recalculates from the base unit, never from the last bonus.
function career(name: string, effect: string, changes: Partial<Bonuses>, from?: Career) {
  return { name, effect, from, bonus: { ...base, ...changes } };
}

export const CAREERS: Record<Career, ReturnType<typeof career>> = {
  ranger: career('巡行士', '移动 +1，命中 +5', { move: 1, accuracy: 5 }),
  warden: career('守垒士', '双防 +2', { def: 2, res: 2 }),
  duelist: career('游斗士', '速度 +2', { speed: 2 }),
  scholar: career('谋士', '个人战技次数 +1', { uses: 1 }),
  windrider: career('驭风骑', '移动 +2，命中 +5，魔防 −1', { move: 2, accuracy: 5, res: -1 }, 'ranger'),
  marshal: career('镇关将', '双防 +3，生命 +6，移动 −1', { def: 3, res: 3, hp: 6, move: -1 }, 'warden'),
  fencer: career('疾剑客', '速度 +3，暴击 +6，物防 −1', { speed: 3, crit: 6, def: -1 }, 'duelist'),
  tactician: career('军师', '个人战技次数与最大射程各 +1，移动 −1', { uses: 1, reach: 1, move: -1 }, 'scholar'),
};

export const promotions = (Object.keys(CAREERS) as Career[]).filter((id) => CAREERS[id].from);
export const careerBonus = (id?: Career) => (id ? CAREERS[id].bonus : base);
export function isCareer(id: unknown): id is Career {
  return typeof id === 'string' && Object.hasOwn(CAREERS, id);
}

export function levelEligible(id: Career, chapter: number, level: number) {
  return !CAREERS[id].from || (chapter >= promotionChapter && level >= promotionLevel);
}

export function canCertify(c: Campaign, hero: HeroId, next: Career) {
  const growth = c.roster[hero];
  if (!growth || !isCareer(next) || !c.taught.includes(hero) || growth.career === next) return false;
  if (!['camp', 'council', 'expeditionCamp'].includes(c.stage)) return false;
  const { from } = CAREERS[next];
  return (!from || growth.career === from) && levelEligible(next, companyChapter(c), growth.level);
}
