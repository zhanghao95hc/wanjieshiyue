import { HEROES } from './data';
import type { Campaign, HeroId, Preparation } from './types';

export const PREPARATIONS: Record<Preparation, { name: string; gold: number; supply: number; description: string }> = {
  medicine: { name: '行军药剂', gold: 30, supply: 1, description: '每位伙伴额外携带1瓶药剂。基础药剂和武器会在出战时自动补满。' },
  barrier: { name: '车队护符', gold: 60, supply: 2, description: '全队与两辆车开战时获得4点护盾，吸收实际伤害后消耗。' },
  scout: { name: '侦察与干扰', gold: 70, supply: 2, description: '提前标明增援入口；机关首轮脉冲延后2回合，增援响应延后1回合。' },
};
export const prepared = (c: Campaign): Preparation[] => [...new Set([...(c.preparations ?? []), ...(c.restock ? ['medicine' as const] : [])])];
export function trainingBenefit(hero: HeroId, focus: 'attack' | 'guard') {
  return focus === 'attack' ? HEROES[hero].signature.kind === 'heal' ? '普通攻击+2' : '攻击+2；伤害战技额外威力+2' : HEROES[hero].signature.kind === 'heal' ? '生命+4、双防+1；援护恢复+4、护盾+4' : '生命+4、双防+1；个人战技次数+1';
}
