import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { battleReducer, createBattle, distance, enemyPlan } from '../src/game/battle';
import { campaignReducer as step } from '../src/game/campaign';
import {
  cartDelivered,
  cartDestination,
  fieldNodes,
  heaterCart,
  openKiln,
  missionBriefing,
  operable,
} from '../src/game/expedition';
import { buildPlayback } from '../src/game/playback';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { Battle, Campaign, ExpeditionMission } from '../src/game/types';
import { planNext } from './strategy';

const start = decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
const port = decodeSave(readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8'))!;
const restore = (c: Campaign) => decodeSave(encodeSave(c));
const unit = (b: Battle, id: string) => b.units.find((u) => u.id === id)!;
const operate = (b: Battle, id: string, node: string) => battleReducer(b, { type: 'OPERATE', id, node });
function depart(mission: ExpeditionMission, difficulty: Campaign['difficulty'] = 'standard') {
  const c = mission === 'beacon' ? port : mission === 'kiln' ? openKiln(start) : start;
  const camp = { ...c, difficulty, expedition: { ...c.expedition!, mission } };
  return step(step(camp, { type: 'MARCH' }), { type: 'START_MISSION' });
}

describe('Standard campaign field orders', () => {
  it('intercepts the first gate and returns the meter with the final operator', () => {
    const c = depart('foundry'),
      b = c.battle!;
    unit(b, 'keeper-north').hp = 0;
    unit(b, 'keeper-south').hp = 0;
    Object.assign(unit(b, 'lan'), { x: 9, y: 2 });
    Object.assign(unit(b, 'zhao'), { x: 11, y: 7 });
    const north = operate(b, 'lan', 'north');
    expect(north.reinforcements).toBe(true);
    const both = operate(north, 'zhao', 'south');
    expect(both.field?.carrier).toBe('zhao');
    expect(both.status).toBe('playing');
    expect(enemyPlan(both, unit(both, 'patrol0')).order.title).toContain('拦截');
    expect(restore({ ...c, battle: both })?.battle).toEqual(both);
    const before = battleReducer(both, { type: 'REWIND', index: 0 });
    expect(before.field?.carrier).toBeUndefined();
    expect(before.reinforcements).toBe(false);
    expect(before.units.some((u) => u.id === 'patrol0')).toBe(false);
    const desk = fieldNodes(both).find((n) => n.id === 'gauge')!;
    expect(operable(both, { ...unit(both, 'lan'), x: 1, y: 4 }, desk)).toBe(false);
    expect(operable(both, { ...unit(both, 'zhao'), x: 1, y: 4 }, desk)).toBe(true);
    const broken = structuredClone(both);
    broken.field!.carrier = 'patrol0';
    expect(restore({ ...c, battle: broken })).toBeNull();
    unit(both, 'zhao').hp = 0;
    const resumed = battleReducer(both, { type: 'WAIT', id: 'liang' });
    expect(resumed.field!.carrier).toBe('lan');
  });

  it('moves the heater by one partner action per round, preserving both cart and history', () => {
    const c = depart('kiln'),
      b = c.battle!;
    const action = { type: 'OPERATE', id: 'lan', node: 'heater' } as const;
    const next = battleReducer(b, action);
    expect(distance(heaterCart(b)!, heaterCart(next)!)).toBe(3);
    expect(unit(next, 'lan').acted).toBe(true);
    expect(next.field?.pushed).toBe(1);
    const playback = buildPlayback(b, next, action);
    expect(playback[0].actor).toBe('heater');
    expect(heaterCart(playback[0].after)).toEqual(heaterCart(next));
    const sign = fieldNodes(next).find((n) => n.id === 'heater')!;
    expect(operable(next, { ...unit(next, 'liang'), x: sign.x, y: sign.y + 1 }, sign)).toBe(false);
    expect(restore({ ...c, battle: next })?.battle).toEqual(next);
    const undo = battleReducer(next, { type: 'REWIND', index: 0 });
    expect(undo.field?.pushed).toBeUndefined();
    expect(heaterCart(undo)).toEqual(heaterCart(b));
    next.field!.pushed = 2;
    expect(restore({ ...c, battle: next })).toBeNull();
  });

  it('respects enemy obstructions and cannot settle at a distant valve or with a lost cart', () => {
    const b = depart('kiln').battle!;
    Object.assign(unit(b, 'lan'), { x: 10, y: 6 });
    Object.assign(unit(b, 'post0'), { x: 2, y: 4 });
    Object.assign(unit(b, 'post1'), { x: 1, y: 5 });
    expect(cartDestination(b)).toBeUndefined();
    b.field!.opened.push('south');
    b.field!.held = 2;
    expect(cartDelivered(b)).toBe(false);
    expect(battleReducer(b, { type: 'WAIT', id: 'lan' }).status).toBe('playing');
    heaterCart(b)!.hp = 0;
    expect(battleReducer(b, { type: 'WAIT', id: 'lan' }).status).toBe('lost');
  });

  for (const mission of ['foundry', 'kiln', 'beacon'] as const) {
    it('preserves in-progress 0.11 objectives on load, rewind and retry for ' + mission, () => {
      const c = depart(mission);
      // Reproduce the pre-0.12 standard core shape, including its original unit set.
      const b = c.battle!;
      delete b.field!.staged;
      delete b.elites;
      b.units = b.units.filter((u) => u.id !== 'heater');
      const staged = structuredClone(b);
      c.battle = battleReducer(b, { type: 'WAIT', id: 'lan' });
      const loaded = restore(c)!;
      expect(loaded.battle?.field?.staged).toBeUndefined();
      expect(createBattle(loaded, mission).field?.staged).toBeUndefined();
      const rewound = battleReducer(loaded.battle!, { type: 'REWIND', index: 0 });
      expect(rewound.field).toEqual(staged.field);
      expect(rewound.units).toEqual(staged.units);
      let old = rewound;
      for (let i = 0; i < 300 && old.status === 'playing'; i++) old = battleReducer(old, planNext(old)!);
      expect(old.status, old.reason).toBe('won');
      expect(old.field?.carrier).toBeUndefined();
      expect(heaterCart(old)).toBeUndefined();
      if (mission === 'beacon') expect(old.field?.held).toBe(0);
      const corrupt = structuredClone(loaded);
      corrupt.battle!.past[0].core.field!.staged = true;
      expect(restore(corrupt)).toBeNull();
      const story = depart(mission, 'story');
      expect(story.battle!.field?.staged).toBeUndefined();
      const objective = missionBriefing(depart(mission).battle!).objective;
      expect(objective).toContain({ foundry: '携表', kiln: '暖炉车', beacon: '分守' }[mission]);
      expect(missionBriefing(loaded.battle!).objective).toBe(missionBriefing(story.battle!).objective);
      expect(missionBriefing(story.battle!).objective).not.toBe(objective);
      story.battle!.field!.staged = true;
      expect(restore(story)).toBeNull();
    });
  }

  it('requires two survivors only until the harbor signal has been relayed', () => {
    const b = depart('beacon').battle!;
    for (const u of b.units) if (u.side === 'ally' && u.id !== 'lan') u.hp = 0;
    expect(battleReducer(b, { type: 'WAIT', id: 'lan' }).status).toBe('lost');
    b.field!.opened.push('south', 'north');
    b.field!.held = 1;
    Object.assign(unit(b, 'lan'), { x: 12, y: 5 });
    expect(operate(b, 'lan', 'signal').status).toBe('won');
  });
});
