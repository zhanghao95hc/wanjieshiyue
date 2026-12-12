import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { battleReducer, createBattle, distance, enemyPlan, key, movement } from '../src/game/battle';
import { campaignReducer as step, newCampaign } from '../src/game/campaign';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { Battle, Campaign, HeatPriority } from '../src/game/types';
import { planNext } from './strategy';

const raw = readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8');
const depart = (c: Campaign) => step(step(c, { type: 'MARCH' }), { type: 'START_MISSION' });
const unit = (b: Battle, id: string) => b.units.find((u) => u.id === id)!;
const enemies = (b: Battle) => b.units.filter((u) => u.side === 'enemy');
function kiln(priority: HeatPriority) {
  const c = decodeSave(raw)!;
  return createBattle({ ...c, expedition: { ...c.expedition!, mission: 'kiln', priority } }, 'kiln');
}

function verifyNext(b: Battle, id: string) {
  const actor = unit(b, id);
  const current: Battle = { ...b, phase: 'enemy', cursor: enemies(b).indexOf(actor) };
  const before = structuredClone(current);
  const plan = enemyPlan(current, actor);
  expect(current).toEqual(before);
  expect(movement(current, actor).has(key(plan.destination))).toBe(true);
  const next = battleReducer(current, { type: 'ENEMY_STEP' });
  expect(unit(next, id)).toMatchObject(plan.destination);
  const attack = next.logs.find((l) => l.id > current.serial && l.visual?.kind === 'strike');
  expect(attack?.visual?.target).toBe(plan.best?.target.id);
  return next;
}

describe('敌方分工、意图与实际行动', () => {
  it('密令护卫守在信使身侧，诱饵在警戒圈外时放弃追击', () => {
    const b = createBattle(newCampaign(), 'warrant');
    const escort = unit(b, 'escort'),
      courier = unit(b, 'courier');
    Object.assign(unit(b, 'lan'), { x: 8, y: 3 });
    const far = enemyPlan(b, escort);
    expect(far.order.title).toBe('护令');
    expect(far.best).toBeNull();
    expect(distance(far.destination, courier)).toBe(1);
    expect(far.intent).toContain('L5');
    verifyNext(b, 'escort');
    Object.assign(unit(b, 'lan'), { x: 10, y: 4 });
    const near = enemyPlan(b, escort);
    expect(near.best?.target.id).toBe('lan');
    expect(distance(near.destination, courier)).toBeLessThanOrEqual(2);
    verifyNext(b, 'escort');
    expect(enemyPlan(b, courier).canMove).toBe(false);
  });

  it('听证侧翼绕向证人车后方，增援从两侧包抄', () => {
    const b = createBattle(newCampaign(), 'testimony');
    const flank = unit(b, 'flank');
    expect(enemyPlan(b, flank).order.title).toBe('绕后牵制');
    verifyNext(b, 'flank');
    flank.disarm = 1;
    const disarmed = enemyPlan(b, flank);
    expect(disarmed.best).toBeNull();
    expect(disarmed.intent).toContain('缴械中');
    expect(disarmed.destination.x).toBeLessThan(unit(b, 'witness').x);
    verifyNext(b, 'flank');
    const next = battleReducer(
      { ...b, phase: 'enemy', turn: 2, cursor: enemies(b).length },
      { type: 'ENEMY_STEP' },
    );
    const north = enemyPlan(next, unit(next, 'east0')),
      south = enemyPlan(next, unit(next, 'east1'));
    expect(north.order.rally!.y).toBeLessThan(unit(next, 'witness').y);
    expect(south.order.rally!.y).toBeGreaterThan(unit(next, 'witness').y);
    verifyNext(next, 'east0');
    verifyNext(next, 'east1');
  });

  it('北闸复位后守军和巡兵驰援南闸，回溯、旧档载入均重新计算', () => {
    const c = depart(decodeSave(raw)!);
    const b = c.battle!;
    const duty = (state: Battle, id: string) => enemyPlan(state, unit(state, id)).order.title;
    expect(duty(b, 'keeper-north')).toBe('固守');
    expect(duty(b, 'post4')).toBe('守北闸');
    expect(duty(b, 'post1')).toBe('守南闸');
    unit(b, 'keeper-north').hp = 0;
    Object.assign(unit(b, 'lan'), { x: 8, y: 2 });
    const opened = battleReducer(b, { type: 'OPERATE', id: 'lan', node: 'north' });
    expect(duty(opened, 'post4')).toBe('驰援南闸');
    const restored = decodeSave(encodeSave({ ...c, battle: opened }))!.battle!;
    expect(duty(restored, 'post4')).toBe('驰援南闸');
    verifyNext(restored, 'post4');
    expect(duty(battleReducer(restored, { type: 'REWIND', index: 0 }), 'post4')).toBe('守北闸');
    const response = battleReducer(
      { ...restored, phase: 'enemy', turn: 3, cursor: enemies(b).length },
      { type: 'ENEMY_STEP' },
    );
    expect(duty(response, 'patrol0')).toBe('驰援南闸');
    expect(duty(response, 'patrol1')).toBe('守南闸');
    const patrol = unit(response, 'patrol0');
    const plan = enemyPlan(response, patrol);
    const gate = unit(response, 'keeper-south');
    expect(distance(plan.destination, gate)).toBeLessThan(distance(patrol, gate));
    verifyNext(response, 'patrol0');
    verifyNext(response, 'patrol1');
  });

  it('南阀开启后同等条件下改为优先打断值守，定身只限制移动', () => {
    const b = kiln('ward');
    b.support = [];
    const actor = unit(b, 'post3'),
      lead = unit(b, 'lan'),
      second = b.units[1];
    Object.assign(actor, { x: 10, y: 6, root: 1 });
    Object.assign(lead, { x: 9, y: 6 });
    Object.assign(second, { ...lead, id: second.id, hero: second.hero, name: second.name, x: 10, y: 7 });
    expect(enemyPlan(b, actor).best?.target.id).toBe('lan');
    b.field!.opened = ['south'];
    const plan = enemyPlan(b, actor);
    expect(plan.order.title).toBe('打断值守');
    expect(plan.best?.target.id).toBe(second.id);
    expect(plan.intent).toContain('原地攻击');
    expect(plan.canMove).toBe(false);
    verifyNext(b, 'post3');
    actor.disarm = 1;
    expect(enemyPlan(b, actor).best).toBeNull();
    verifyNext(b, 'post3');
  });

  it('泵房线随监工阵位变化，监工先撤则转守未开的北阀', () => {
    const b = kiln('pump'),
      escort = unit(b, 'post3'),
      boss = unit(b, 'overseer');
    expect(enemyPlan(b, boss).order.title).toBe('守北阀');
    expect(enemyPlan(b, escort).order.title).toBe('接应监工');
    const moved = verifyNext(b, 'overseer');
    const next = enemyPlan(moved, unit(moved, 'post3'));
    expect(next.order.post?.center).toEqual(unit(moved, 'overseer'));
    expect(next.order.rally).not.toEqual(enemyPlan(b, escort).order.rally);
    boss.hp = 0;
    expect(enemyPlan(b, escort).order.title).toBe('守北阀');
    verifyNext(b, 'post3');
  });
});

describe('固定策略复测关卡', () => {
  function play(initial: Battle) {
    let b = initial;
    for (let i = 0; i < 450 && b.status === 'playing'; i++) {
      const next = battleReducer(b, planNext(b)!);
      expect(next).not.toBe(b);
      b = next;
    }
    expect(b.status, b.mission + ' · ' + b.reason).toBe('won');
    return b;
  }
  it.each(['story', 'standard'] as const)('%s 的两条第二章路线及盐湾两种供暖方案均可完成', (difficulty) => {
    for (const mission of ['testimony', 'warrant'] as const)
      play(createBattle({ ...newCampaign(), difficulty }, mission));
    const c = depart({ ...decodeSave(raw)!, difficulty });
    const report = step({ ...c, battle: play(c.battle!) }, { type: 'REPORT_NEXT' });
    const next = step(report, { type: 'REPORT_NEXT' });
    for (const priority of ['ward', 'pump'] as const)
      play(depart(step(next, { type: 'HEAT_PRIORITY', priority })).battle!);
  });
});
