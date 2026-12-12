import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { areaChanges, battleReducer as act, createBattle, enemyPlan, forecast } from '../src/game/battle';
import { projectCombat } from '../src/game/combat-projection';
import { campaignReducer, newCampaign } from '../src/game/campaign';
import { welcomeRecruits } from '../src/game/company';
import { eliteStance, eliteStrike } from '../src/game/elites';
import { encodeSave, decodeSave } from '../src/game/storage';
import type { Battle, Campaign, ExpeditionMission, Mode, Unit } from '../src/game/types';

const camp = decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
const field = (mission: ExpeditionMission, priority: 'ward' | 'pump' = 'ward') =>
  createBattle(
    { ...camp, difficulty: 'standard', expedition: { ...camp.expedition!, mission, priority } },
    mission,
  );
const unit = (b: Battle, id: string) => b.units.find((u) => u.id === id)!;
const stance = (b: Battle, id: string) => eliteStance(b, unit(b, id))!;
const classic = (b: Battle): Battle => ({ ...b, elites: undefined });
const enemies = (b: Battle) => b.units.filter((u) => u.side === 'enemy');
const runAI = (b: Battle, u: Unit) =>
  act({ ...b, phase: 'enemy', cursor: enemies(b).indexOf(u) }, { type: 'ENEMY_STEP' });
const finishRound = (b: Battle) =>
  act({ ...b, phase: 'enemy', cursor: enemies(b).length }, { type: 'ENEMY_STEP' });
const combat = (b: Battle, a: Unit, t: Unit, mode: Mode = 'attack') =>
  act(b, { type: 'COMBAT', id: a.id, target: t.id, mode });
const certain = (a: Unit) => Object.assign(a, { accuracy: 200, skill: 0, crit: 0 });
const difference = (b: Battle, a: Unit, t: Unit) =>
  forecast(b, a, t, 'attack').damage - forecast(classic(b), a, t, 'attack').damage;

describe('精英预警、破解与实战', () => {
  it('断桥执事每两轮共鸣，预判、敌方主动攻击、反击、回溯与关闭调配器都取当前状态', () => {
    const initial = createBattle(newCampaign(), 'bridge');
    expect(stance(initial, 'e5').mark).toBe('蓄势');
    const b = finishRound(initial);
    expect(stance(b, 'e5').mark).toBe('共鸣');
    expect(b.logs.at(-1)?.text).toContain('执事每击 +3');
    const oracle = certain(unit(b, 'e5')),
      hero = certain(unit(b, 'natasha'));
    Object.assign(hero, { x: 10, y: 4, hp: 60, maxHp: 60, shield: 5 });
    Object.assign(oracle, { root: 1, hp: 70, maxHp: 70 });
    expect(difference(b, oracle, hero)).toBe(3);
    const plan = enemyPlan(b, oracle);
    expect(plan.best?.target.id).toBe(hero.id);
    expect(plan.best?.attack.elite).toContain('伤害 +3');
    const ai = runAI(b, oracle);
    const strike = ai.logs.find((l) => l.id > b.serial && l.visual?.kind === 'strike');
    expect(strike?.text).toContain('共鸣脉冲');
    expect(strike?.amount).toBe(plan.best!.attack.damage - hero.shield);
    const proj = projectCombat(b, hero, oracle, 'attack');
    const resolved = combat(b, hero, oracle);
    expect(proj.possibleCounter?.elite).toContain('共鸣');
    expect(unit(resolved, hero.id).hp).toBe(proj.actorHp);
    expect(unit(resolved, 'e5').hp).toBe(proj.targetHp);
    const operator = unit(b, 'lan');
    Object.assign(operator, { x: 9, y: 2 });
    const disabled = act(b, { type: 'INTERACT', id: operator.id, what: 'device' });
    expect(stance(disabled, 'e5').mark).toBe('断流');
    expect(difference(disabled, oracle, hero)).toBe(0);
    expect(difference(disabled, hero, oracle)).toBe(2);
    expect(stance(act(disabled, { type: 'REWIND', index: 0 }), 'e5').mark).toBe('共鸣');
  });

  it('密令保护取决于指定护卫的位置及缴械，缴械结束后恢复', () => {
    const b = createBattle(newCampaign(), 'warrant');
    const courier = unit(b, 'courier'),
      guard = unit(b, 'escort'),
      hero = unit(b, 'lan'),
      mage = certain(unit(b, 'harry'));
    Object.assign(hero, { x: 11, y: 4 });
    Object.assign(mage, { x: 9, y: 3, power: 8 });
    expect(guard.name).toBe('信使护卫');
    expect(difference(b, hero, courier)).toBe(-3);
    const disrupted = combat(b, mage, guard, 'skill');
    expect(unit(disrupted, 'escort').disarm).toBe(1);
    expect(stance(disrupted, 'courier').mark).toBe('孤立');
    expect(difference(disrupted, hero, courier)).toBe(2);
    const recovered = runAI(disrupted, unit(disrupted, 'escort'));
    expect(stance(recovered, 'courier').mark).toBe('护印');
    guard.x--;
    expect(difference(b, hero, courier)).toBe(2);
    guard.hp = 0;
    expect(stance(b, 'courier').hint).toContain('撤退');
    expect(eliteStrike(b, hero, unit(b, 'gate1'))).toBeUndefined();
  });

  it('北闸水幕按出手位置判定，同列同排减伤，斜向可突破，波及不吃修正', () => {
    const b = field('foundry'),
      gate = unit(b, 'keeper-north'),
      hero = certain(unit(b, 'liang'));
    Object.assign(hero, { x: gate.x - 2, y: gate.y });
    expect(difference(b, hero, gate)).toBe(-3);
    Object.assign(hero, { x: gate.x, y: gate.y + 2 });
    expect(difference(b, hero, gate)).toBe(-3);
    Object.assign(hero, { x: gate.x - 1, y: gate.y + 1 });
    expect(difference(b, hero, gate)).toBe(2);
    const preview = projectCombat(b, hero, gate, 'attack');
    const done = combat(b, hero, gate);
    expect(unit(done, gate.id).hp).toBe(preview.targetHp);
    expect(unit(done, gate.id).shield).toBe(preview.targetShield);
    expect(done.logs.some((l) => l.text.includes('纵横水幕'))).toBe(true);
    const other = unit(b, 'post0');
    Object.assign(other, { x: gate.x, y: gate.y + 1 });
    gate.shield = 0;
    expect(areaChanges(b, other, 'splash').find((change) => change.unit === gate)?.amount).toBe(4);
  });

  it('南闸重甲可以被术式和破甲破解，防御降低在破甲命中后才生效', () => {
    const b = field('foundry'),
      gate = unit(b, 'keeper-south'),
      hero = certain(unit(b, 'zhao')),
      caster = unit(b, 'liang');
    Object.assign(gate, { hp: 150, maxHp: 150 });
    Object.assign(hero, { x: gate.x - 1, y: gate.y });
    expect(difference(b, hero, gate)).toBe(-3);
    expect(difference(b, caster, gate)).toBe(2);
    const preview = projectCombat(b, hero, gate, 'skill');
    expect(preview.f.elite).toContain('−3');
    const after = combat(b, hero, gate, 'skill');
    expect(unit(after, gate.id).hp).toBe(preview.targetHp);
    expect(stance(after, gate.id).mark).toBe('甲裂');
    expect(difference(after, unit(after, 'lan'), unit(after, gate.id))).toBe(2);
    const refreshed = runAI(after, unit(after, gate.id));
    expect(stance(refreshed, gate.id).mark).toBe('重甲');
  });

  it.each(['ward', 'pump'] as const)('监工的增压只在本线阀门操作后解除 · %s', (priority) => {
    const b = field('kiln', priority),
      boss = unit(b, 'overseer'),
      hero = unit(b, 'lan');
    Object.assign(hero, { x: boss.x - 1, y: boss.y, def: 6 });
    expect(difference(b, boss, hero)).toBe(2);
    expect(difference(b, hero, boss)).toBe(-2);
    const before = forecast(b, hero, boss, 'attack');
    expect(before.counter?.elite).toContain('伤害 +2');
    const expected = priority === 'ward' ? 'south' : 'north';
    expect(stance(b, boss.id).hint).toContain(priority === 'ward' ? '病舍南阀' : '泵房北阀');
    b.field!.opened.push(expected === 'south' ? 'north' : 'south');
    expect(stance(b, boss.id).mark).toBe('增压');
    b.field!.opened = [expected];
    expect(stance(b, boss.id).mark).toBe('泄压');
    expect(difference(b, hero, boss)).toBe(0);
    expect(difference(b, boss, hero)).toBe(-2);
  });

  it('守塔人的雾隐按引灯数量改变命中。绞盘不算灯，回溯会还原浓雾', () => {
    const b = field('beacon'),
      foe = unit(b, 'fogmaster'),
      hero = unit(b, 'lan');
    Object.assign(hero, { x: 10, y: 4, accuracy: 78, skill: 5 });
    const hit = forecast(classic(b), hero, foe, 'attack').hit;
    const operator = unit(b, 'hermione');
    Object.assign(operator, { x: 9, y: 3 });
    b.field!.opened = ['rescue'];
    b.cache = true;
    expect(forecast(b, hero, foe, 'attack').hit).toBe(hit - 15);
    const first = act(b, { type: 'OPERATE', id: operator.id, node: 'north' });
    expect(stance(first, foe.id).mark).toBe('散雾');
    expect(forecast(first, hero, foe, 'attack').hit).toBe(hit);
    const secondOperator = unit(first, 'liang');
    Object.assign(secondOperator, { x: 9, y: 7 });
    const lit = act(first, { type: 'OPERATE', id: secondOperator.id, node: 'south' });
    expect(stance(lit, foe.id).mark).toBe('显形');
    expect(forecast(lit, hero, foe, 'attack').hit).toBe(hit + 10);
    expect(forecast(lit, { ...hero, accuracy: 99 }, foe, 'attack').hit).toBe(100);
    expect(stance(act(lit, { type: 'REWIND', index: 0 }), foe.id).mark).toBe('浓雾');
  });
});

describe('精英存档及重试边界', () => {
  it('新标准战役保存当前机制及所有快照，标志造假或混用旧规则不能加载', () => {
    const c = welcomeRecruits({ ...newCampaign(), stage: 'camp' });
    const start = campaignReducer(campaignReducer(c, { type: 'DEPART' }), { type: 'START_MISSION' });
    const state = campaignReducer(start, { type: 'BATTLE', action: { type: 'WAIT', id: 'lan' } });
    expect(state.battle!.elites).toBe(true);
    expect(decodeSave(encodeSave(state))).toEqual(state);
    const missing = structuredClone(state);
    delete missing.battle!.past[0].core.elites;
    expect(decodeSave(encodeSave(missing))).toBeNull();
    delete missing.battle!.elites;
    const old = decodeSave(encodeSave(missing))!;
    expect(old.battle).toEqual(missing.battle);
    expect(stance(old.battle!, 'e5')).toBeUndefined();
    const lost: Campaign = { ...old, battle: { ...old.battle!, status: 'lost' } };
    const retry = campaignReducer(lost, {
      type: 'REGROUP',
      party: old.battle!.units.filter((u) => u.hero).map((u) => u.hero!),
    });
    expect(retry.battle?.status).toBe('playing');
    expect(retry.battle?.elites).toBeUndefined();
    for (const bad of ['true', false, 1, null]) {
      const altered = JSON.parse(encodeSave(state));
      altered.state.battle.elites = bad;
      expect(decodeSave(JSON.stringify(altered))).toBeNull();
    }
  });

  it('故事难度、训练与公开听证不启用具名精英机制', () => {
    for (const mission of ['training', 'testimony'] as const)
      expect(createBattle(newCampaign(), mission).elites).toBeUndefined();
    const b = createBattle(newCampaign('story'), 'bridge');
    expect(b.elites).toBeUndefined();
    expect(stance(b, 'e5')).toBeUndefined();
    expect(stance(createBattle(newCampaign(), 'bridge'), 'e1')).toBeUndefined();
  });
});
