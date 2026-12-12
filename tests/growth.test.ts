import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { GrowthPreview, GrowthReport } from '../src/components/GrowthPreview';
import { attackSpeed, createBattle, heroUnit } from '../src/game/battle';
import { campaignReducer as step, newCampaign } from '../src/game/campaign';
import { ALL_HERO_IDS, HEROES } from '../src/game/data';
import {
  experienceStep,
  grantExperience,
  growthRoute,
  growthText,
  levelCap,
  levelGains,
  statNames,
  talentAt,
} from '../src/game/growth';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { Campaign, HeroId } from '../src/game/types';
import { planNext } from './strategy';

const load = (chapter: string) =>
  decodeSave(readFileSync(new URL('../docs/' + chapter + '_章节起点.json', import.meta.url), 'utf8'))!;
const roundTrip = (state: Campaign) => decodeSave(encodeSave(state));
const preview = (state: Campaign, hero: HeroId, coachTo?: number) =>
  renderToStaticMarkup(createElement(GrowthPreview, { state, hero, coachTo }));
const level = (state: Campaign, hero: HeroId, lv: number) => ({
  ...state,
  roster: { ...state.roster, [hero]: { ...(state.roster[hero] ?? state.roster.lan), level: lv } },
});
const stats = Object.keys(statNames) as (keyof typeof statNames)[];

describe('个人成长曲线', () => {
  it('全部角色在五级有独立的累计成长，六条路线不削弱旧版基础属性', () => {
    const routes = new Set(),
      fifth = new Set();
    const base = newCampaign();
    for (const id of ALL_HERO_IDS) {
      routes.add(growthRoute(id).name);
      const gains = levelGains(id, 1, 5);
      expect(gains.hp).toBeGreaterThanOrEqual(8);
      expect(gains.power).toBeGreaterThanOrEqual(4);
      expect(gains.power).toBeLessThanOrEqual(5);
      expect(gains.strength).toBe(4);
      expect(Math.min(gains.def, gains.res)).toBeGreaterThanOrEqual(2);
      expect(stats.reduce((sum, stat) => sum + gains[stat] / (stat === 'hp' ? 2 : 1), 0)).toBe(20);
      fifth.add(JSON.stringify(gains));
      const one = heroUnit(id, 0, 0, level(base, id, 1)),
        five = heroUnit(id, 0, 0, level(base, id, 5));
      for (const stat of stats) expect(five[stat]! - one[stat]!).toBe(gains[stat]);
      expect(five.move).toBe(HEROES[id].stats.move);
      expect(five.range).toEqual(one.range);
      expect(five.skills).toBe(one.skills);
    }
    expect(routes.size).toBe(6);
    expect(fifth.size).toBe(ALL_HERO_IDS.length);
  });

  it('同一次跨级和逐级获得的增量一致，后续周期如实重复', () => {
    for (const id of ALL_HERO_IDS) {
      const total = levelGains(id, 1, 1);
      for (let n = 2; n <= levelCap; n++) {
        const step = levelGains(id, n - 1, n);
        for (const stat of stats) total[stat] += step[stat];
        if (n <= 10) expect(talentAt(id, n)).toBe(talentAt(id, n + 4));
      }
      expect(total).toEqual(levelGains(id, 1, levelCap));
      expect(levelGains(id, 3, 7)).toEqual(levelGains(id, 1, 5));
    }
    expect(growthText('zhao', 1, 2)).toBe('生命+4 · 攻击+1 · 力量+1');
    expect(growthText('zhao', 2, 3)).toContain('物防+2 · 魔防+1');
    expect(growthText('harry', 2, 3)).toContain('攻击+2');
    expect(levelGains('lan', 1, 2).luck).toBe(1);
    expect(levelGains('natasha', 1, 2).speed).toBe(1);
    expect(levelGains('brun', 1, 2).def).toBe(1);
    expect(levelGains('liang', 1, 2).skill).toBe(1);
  });

  it('研修、结界、职业调整逐项独立，来回转职和重复部署不会多加属性', () => {
    const c = { ...load('潮痕工坊'), ward: true };
    const prev = heroUnit('zhao', 0, 0, c);
    expect(c.roster.zhao).toMatchObject({ level: 5, attack: 1 });
    const expected = levelGains('zhao', 1, 5);
    expect(prev.maxHp).toBe(HEROES.zhao.stats.hp + 2 + expected.hp);
    expect(prev.power).toBe(HEROES.zhao.stats.power + 2 + expected.power);
    const warden = step(c, { type: 'CERTIFY', hero: 'zhao', career: 'warden' });
    const promoted = step(warden, { type: 'CERTIFY', hero: 'zhao', career: 'marshal' });
    const after = heroUnit('zhao', 0, 0, promoted);
    expect(after).toMatchObject({
      maxHp: prev.maxHp + 6,
      def: prev.def + 3,
      res: prev.res + 3,
      power: prev.power,
      move: prev.move - 1,
    });
    const switched = step(step(promoted, { type: 'CERTIFY', hero: 'zhao', career: 'duelist' }), {
      type: 'CERTIFY',
      hero: 'zhao',
      career: 'warden',
    });
    expect(heroUnit('zhao', 0, 0, switched)).toEqual(heroUnit('zhao', 0, 0, warden));
    const six = heroUnit('zhao', 0, 0, level(promoted, 'zhao', 6));
    const inc = levelGains('zhao', 5, 6);
    for (const stat of stats) expect(six[stat]! - after[stat]!).toBe(inc[stat]);
    expect(attackSpeed(six)).toBeGreaterThanOrEqual(attackSpeed(after));
    expect(createBattle(promoted, 'foundry').units[1]).toEqual(createBattle(promoted, 'foundry').units[1]);
  });

  it('候补合练和预览按欠缺等级一次算清，保留经验并记入日志', () => {
    const c = load('潮痕工坊');
    c.roster.alu.xp = 17;
    const before = heroUnit('alu', 0, 0, c);
    const text = growthText('alu', 1, 3);
    const html = preview(c, 'alu', 3);
    expect(html).toContain('成长 · 游击');
    expect(html).toContain('经验 17/60');
    expect(html).toContain('合练至 Lv.3');
    expect(html).toContain(text);
    const coached = step(c, { type: 'COACH', hero: 'alu' });
    expect(coached.roster.alu).toMatchObject({ level: 3, xp: 17 });
    expect(coached.entries.at(-1)).toContain(text);
    expect(roundTrip(coached)).toEqual(coached);
    const after = heroUnit('alu', 0, 0, coached);
    expect(after.speed - before.speed).toBe(1);
    expect(after.hp - before.hp).toBe(6);
    expect(step(coached, { type: 'COACH', hero: 'alu' })).toBe(coached);
  });

  it('用合法指令通过序章，战报的经验、实际升级和下一场面板一致', () => {
    let c = step(step(newCampaign(), { type: 'NEW', difficulty: 'story', name: '小澜' }), {
      type: 'START_MISSION',
    });
    for (let turn = 0; turn < 140; turn++) {
      const action = planNext(c.battle!);
      if (!action) break;
      c = step(c, { type: 'BATTLE', action });
    }
    expect(c.battle!.status).toBe('won');
    const report = step(c, { type: 'REPORT_NEXT' });
    expect(roundTrip(report)).toEqual(report);
    const rendered = renderToStaticMarkup(createElement(GrowthReport, { state: report }));
    expect(rendered).toContain('小澜');
    const camp = step(report, { type: 'REPORT_NEXT' });
    expect(camp.stage).toBe('camp');
    const deployed = createBattle(camp, 'bridge');
    const growth = report.result!.growth!;
    expect(growth.some((g) => g.after > g.before)).toBe(true);
    for (const g of growth) {
      const before = c.battle!.units.find((u) => u.id === g.hero)!;
      const after = deployed.units.find((u) => u.id === g.hero)!;
      expect(g.xp).toBe(before.xp + 35);
      expect(camp.roster[g.hero].xp).toBe(g.xp % experienceStep);
      const increase = levelGains(g.hero, g.before, g.after);
      expect(after.maxHp - before.maxHp).toBe(increase.hp);
      expect(after.power - before.power).toBe(increase.power);
      if (g.after !== g.before) expect(rendered).toContain(growthText(g.hero, g.before, g.after));
      expect(preview(camp, g.hero)).toContain(growthText(g.hero, g.after, g.after + 1));
    }
  });

  it('旧档的战局和回溯快照维持既有数值，下次部署按角色等级派生', () => {
    const c = load('潮痕工坊');
    const active = step(step(c, { type: 'MARCH' }), { type: 'START_MISSION' });
    const zhao = active.battle!.units[1];
    const baseline = HEROES.zhao.stats.hp + 2 * (c.roster.zhao.level - 1) + (c.ward ? 2 : 0);
    zhao.hp = zhao.maxHp = baseline;
    const moved = step(active, { type: 'BATTLE', action: { type: 'WAIT', id: 'zhao' } });
    const loaded = roundTrip(moved)!;
    expect(loaded.battle!.units[1].maxHp).toBe(baseline);
    expect(preview(loaded, 'zhao')).toContain('本场保留出战时的能力');
    const rewind = step(loaded, { type: 'BATTLE', action: { type: 'REWIND', index: 0 } });
    expect(rewind.battle!.units[1].hp).toBe(baseline);
    expect(createBattle(loaded, 'foundry').units[1].hp).toBe(baseline + 4);
    expect(roundTrip(load('归航灯塔'))).toBeTruthy();
  });

  it('经验结算尊重存档等级上限，异常进度和逆向成长不会导入', () => {
    const c = load('潮痕工坊');
    const g = grantExperience({ ...c.roster.zhao, level: 99, xp: 59 }, 100);
    expect(g).toMatchObject({ level: levelCap, xp: 0 });
    expect(grantExperience(g, 50)).toEqual(g);
    expect(grantExperience({ ...g, level: 3, xp: 59 }, 135)).toMatchObject({ level: 6, xp: 14 });
    expect(preview(level(c, 'zhao', levelCap), 'zhao')).not.toContain('Lv.101');
    const badXp = structuredClone(c);
    badXp.roster.zhao.xp = experienceStep;
    expect(roundTrip(badXp)).toBeNull();
    const badGrowth = structuredClone(c);
    badGrowth.result!.growth![0].after = 1;
    expect(roundTrip(badGrowth)).toBeNull();
    const duplicate = structuredClone(c);
    duplicate.result!.growth![1] = duplicate.result!.growth![0];
    expect(roundTrip(duplicate)).toBeNull();
  });
});
