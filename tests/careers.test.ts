import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  attackSpeed,
  battleReducer,
  createBattle,
  heroUnit,
  key,
  rangeFor,
  skillSummary,
  targetLegal,
} from '../src/game/battle';
import { campaignReducer as step, newCampaign } from '../src/game/campaign';
import { CAREERS, promotions } from '../src/game/careers';
import { welcomeRecruits } from '../src/game/company';
import { actionRange } from '../src/game/ranges';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { Campaign, Career, HeroId } from '../src/game/types';

function foundry() {
  return decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
}
const certify = (c: Campaign, career: Career, hero: HeroId = 'zhao') =>
  step(c, { type: 'CERTIFY', career, hero });
const deploy = (c: Campaign) => step(step(c, { type: 'MARCH' }), { type: 'START_MISSION' });
const restore = (c: Campaign) => decodeSave(encodeSave(c));
const promoted = (id: Career) => certify(certify(foundry(), CAREERS[id].from!), id);

describe('职业认证与高阶晋升', () => {
  it('首章必须先接受指导，四种中级职业可以换选且不会叠加', () => {
    const c = welcomeRecruits({ ...newCampaign(), stage: 'camp' });
    expect(certify(c, 'ranger')).toBe(c);
    const taught = step(c, { type: 'TEACH', hero: 'zhao' });
    expect(certify(taught, 'toString' as Career)).toBe(taught);
    const base = heroUnit('zhao', 0, 0, taught);
    let state = taught;
    for (const senior of promotions) {
      const junior = CAREERS[senior].from!;
      state = certify(state, junior);
      expect(state.roster.zhao.career).toBe(junior);
      expect(certify(state, junior)).toBe(state);
      expect(certify(state, senior)).toBe(state);
      expect(restore(state)).toEqual(state);
      const unit = heroUnit('zhao', 0, 0, state);
      expect(unit.move).toBe(base.move + Number(junior === 'ranger'));
      expect(unit.def).toBe(base.def + (junior === 'warden' ? 2 : 0));
      expect(unit.speed).toBe(base.speed + (junior === 'duelist' ? 2 : 0));
      expect(unit.maxSkills).toBe(base.maxSkills + Number(junior === 'scholar'));
    }
    expect(state.gold).toBe(taught.gold);
    expect(state.lessons).toBe(taught.lessons);
    const high = { ...state, roster: { ...state.roster, zhao: { ...state.roster.zhao, level: 5 } } };
    expect(certify(high, 'tactician')).toBe(high);
    expect(
      restore({ ...high, roster: { ...high.roster, zhao: { ...high.roster.zhao, career: 'tactician' } } }),
    ).toBeNull();
  });
  it('第三章晋升需要匹配的中级路线和等级，落后候补可以先合练', () => {
    const c = foundry();
    expect(certify(c, 'marshal')).toBe(c);
    const ranger = certify(c, 'ranger');
    expect(certify(ranger, 'marshal')).toBe(ranger);
    const lesson = step(c, { type: 'FIELD_LESSON', hero: 'alu', focus: 'guard' });
    const junior = certify(lesson, 'warden', 'alu');
    expect(certify(junior, 'marshal', 'alu')).toBe(junior);
    const caught = step(junior, { type: 'COACH', hero: 'alu' });
    const senior = certify(caught, 'marshal', 'alu');
    expect(senior.roster.alu).toMatchObject({ level: 3, career: 'marshal' });
    expect(senior.expedition?.lesson).toBe('alu');
    expect(restore(senior)).toEqual(senior);
  });
  it.each([
    ['windrider', 2, 0, 0, -1, 0, 0, 5, 0],
    ['marshal', -1, 6, 3, 3, 0, 0, 0, 0],
    ['fencer', 0, 0, -1, 0, 3, 6, 0, 0],
    ['tactician', -1, 0, 0, 0, 0, 0, 0, 1],
  ] as const)(
    '%s 的优势与代价写入开战数值，实战中不能转职',
    (id, move, hp, def, res, as, crit, acc, uses) => {
      const original = heroUnit('zhao', 0, 0, foundry());
      const c = deploy(promoted(id)),
        u = c.battle!.units.find((u) => u.hero === 'zhao')!;
      expect(u).toMatchObject({
        career: id,
        role: CAREERS[id].name,
        move: original.move + move,
        hp: original.hp + hp,
        maxHp: original.hp + hp,
        def: original.def + def,
        res: original.res + res,
        crit: original.crit + crit,
        accuracy: original.accuracy + acc,
        skills: original.skills + uses,
        maxSkills: original.maxSkills + uses,
      });
      expect(attackSpeed(u)).toBe(attackSpeed(original) + as);
      expect(certify(c, 'ranger')).toBe(c);
      expect(restore(c)).toEqual(c);
    },
  );
  it('军师的额外射程对齐说明、格子高亮与实战，回溯和重试仍然一致', () => {
    const c = deploy(promoted('tactician')),
      b = c.battle!,
      zhao = b.units[1];
    const enemy = b.units.find((u) => u.side === 'enemy')!;
    Object.assign(enemy, { x: zhao.x + 2, y: zhao.y });
    expect(rangeFor(zhao, 'attack')).toEqual([1, 1]);
    expect(rangeFor(zhao, 'skill')).toEqual([1, 2]);
    expect(skillSummary(zhao)).toContain('1–2格');
    expect(actionRange(b, zhao, 'skill').has(key(enemy))).toBe(true);
    expect(actionRange(b, zhao, 'attack').has(key(enemy))).toBe(false);
    expect(targetLegal(b, zhao, enemy, 'skill')).toBe(true);
    expect(targetLegal(b, zhao, enemy, 'attack')).toBe(false);
    const n = battleReducer(b, { type: 'COMBAT', id: zhao.id, target: enemy.id, mode: 'skill' });
    expect(n.units[1].skills).toBe(zhao.skills - 1);
    const loaded = restore({ ...c, battle: n })!.battle!;
    const rewind = battleReducer(loaded, { type: 'REWIND', index: 0 });
    expect(rewind.units[1]).toMatchObject({ career: 'tactician', skills: zhao.maxSkills });
    const retry = step(
      { ...c, battle: { ...n, status: 'lost' } },
      { type: 'REGROUP', party: c.expedition!.party },
    );
    expect(rangeFor(retry.battle!.units[1], 'skill')).toEqual([1, 2]);
    expect(retry.battle!.units[1].skills).toBe(zhao.maxSkills);
  });
  it('治疗战技保留自援，澜可在三格外缘援护，出战次数与守护研修效果共存', () => {
    const trained = step(foundry(), { type: 'FIELD_LESSON', hero: 'lan', focus: 'guard' });
    const c = certify(certify(trained, 'scholar', 'lan'), 'tactician', 'lan');
    const b = createBattle(c, 'foundry'),
      lan = b.units[0],
      target = b.units[2];
    Object.assign(target, { x: lan.x, y: lan.y + 3, hp: 1 });
    expect(rangeFor(lan, 'skill')).toEqual([0, 3]);
    expect(targetLegal(b, lan, lan, 'skill')).toBe(true);
    expect(lan.maxSkills).toBe(4);
    expect(actionRange(b, lan, 'skill').has(key(target))).toBe(true);
    const n = battleReducer(b, { type: 'COMBAT', id: 'lan', target: target.id, mode: 'skill' });
    expect(n.units[2]).toMatchObject({ hp: 17, shield: 4 });
  });
  it('兼容旧战局，拒绝非法认证、当前职业和回溯点被篡改的存档', () => {
    const old = deploy(certify(foundry(), 'ranger'));
    delete old.battle!.units[1].career;
    expect(restore(old)).toEqual(old);
    expect(rangeFor(restore(old)!.battle!.units[1], 'skill')).toEqual([1, 1]);
    const c = promoted('tactician');
    expect(restore({ ...c, taught: [] })).toBeNull();
    expect(restore({ ...c, roster: { ...c.roster, zhao: { ...c.roster.zhao, level: 2 } } })).toBeNull();
    expect(
      restore({ ...c, roster: { ...c.roster, zhao: { ...c.roster.zhao, career: 'constructor' as Career } } }),
    ).toBeNull();
    const fresh = deploy(c);
    const battle = battleReducer(fresh.battle!, { type: 'WAIT', id: 'zhao' });
    expect(restore({ ...fresh, battle })).toBeTruthy();
    const fake = structuredClone(battle);
    delete fake.units[1].career;
    expect(restore({ ...fresh, battle: fake })).toBeNull();
    Object.assign(battle.past[0].core.units[1], { career: 'marshal', role: '镇关将' });
    expect(restore({ ...fresh, battle })).toBeNull();
  });
});
