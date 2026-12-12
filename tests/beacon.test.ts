import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  alive,
  battleReducer,
  createBattle,
  enemyPlan,
  key,
  missionLimit,
  passable,
} from '../src/game/battle';
import { terrainAt } from '../src/game/data';
import {
  beaconAction,
  beaconState,
  beaconTideRows,
  expeditionProgress,
  fieldNodes,
  firstLight,
  guarded,
  operable,
} from '../src/game/expedition';
import { buildPlayback } from '../src/game/playback';
import { decodeSave } from '../src/game/storage';
import type { Battle, BattleAction, HeatPriority } from '../src/game/types';
import { planNext } from './strategy';

// Deliberately carry the original six without chapter 3–4 growth or optional lessons.
const camp = decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
function harbor(priority: HeatPriority = 'ward', difficulty: Battle['difficulty'] = 'standard') {
  return createBattle(
    {
      ...camp,
      difficulty,
      expedition: { ...camp.expedition!, mission: 'beacon', priority },
    },
    'beacon',
  );
}
const unit = (b: Battle, id: string) => b.units.find((u) => u.id === id)!;
const point = (b: Battle, id: string) => fieldNodes(b).find((n) => n.id === id)!;
const use = (id: string, node: string): BattleAction => ({ type: 'OPERATE', id, node });
const finishRound = (b: Battle) =>
  battleReducer(
    { ...b, phase: 'enemy', cursor: b.units.filter((u) => u.side === 'enemy').length },
    { type: 'ENEMY_STEP' },
  );

describe('Salt Bay harbor', () => {
  it('aligns the six bridge tiles, corner crates, cover and four objectives with the board', () => {
    const b = harbor();
    const counts: Record<string, number> = {};
    for (let x = 0; x < 14; x++)
      for (let y = 0; y < 10; y++) {
        const tile = terrainAt('beacon', x, y);
        counts[tile] = (counts[tile] ?? 0) + 1;
        if (tile === 'bridge') expect([6, 7].includes(x) && [2, 5, 8].includes(y)).toBe(true);
        if (tile === 'wall') expect([0, 1, 12, 13].includes(x) && [0, 1, 8, 9].includes(y)).toBe(true);
      }
    expect(counts).toEqual({ wall: 16, water: 14, bridge: 6, cover: 6, stone: 98 });
    expect(fieldNodes(b).map(key)).toEqual(['9,2', '9,8', '9,5', '12,5']);
    expect(b.units.every((u) => passable(b, u))).toBe(true);
    expect(new Set(b.units.map(key)).size).toBe(b.units.length);
    expect(unit(b, 'fogmaster')).toMatchObject({ x: 11, y: 4, portrait: 'mage' });
  });

  it('allows remote lamps only, locks the tower until both lamps and never requires a kill', () => {
    const b = harbor();
    const mage = unit(b, 'hermione');
    const north = point(b, 'north'),
      rescue = point(b, 'rescue'),
      tower = point(b, 'signal');
    Object.assign(mage, { x: 7, y: 2 });
    Object.assign(unit(b, 'lan'), { x: 11, y: 5 });
    Object.assign(unit(b, 'zhao'), { x: 9, y: 7 });
    expect(operable(b, mage, north)).toBe(true);
    expect(operable(b, { ...mage, hero: 'lan' }, north)).toBe(false);
    expect(operable(b, { ...mage, y: 5 }, rescue)).toBe(false);
    expect(operable(b, { ...mage, y: 5, x: 10 }, tower)).toBe(false);
    const premature = use('lan', 'signal');
    expect(battleReducer(b, premature)).toBe(b);
    const one = battleReducer(b, use(mage.id, 'north'));
    expect(guarded(one, tower)).toBe(true);
    expect(battleReducer(one, premature)).toBe(one);
    const two = battleReducer(one, use('zhao', 'south'));
    expect(guarded(two, tower)).toBe(true);
    expect(two.reinforcements).toBe(true);
    expect(battleReducer(two, premature)).toBe(two);
    expect(finishRound(two).field!.held).toBe(0);
    Object.assign(unit(two, 'liang'), { x: 9, y: 4 });
    const connected = finishRound(two);
    expect(connected.field!.held).toBe(1);
    expect(guarded(connected, tower)).toBe(false);
    expect(operable(connected, { ...mage, y: 5, x: 10 }, tower)).toBe(false);
    expect(two.status).toBe('playing');
    expect(beaconTideRows(two)).toEqual([]);
    expect(expeditionProgress(two)).toContain('M6');
    const won = battleReducer(connected, premature);
    expect(won).toMatchObject({ status: 'won', cache: false, attacks: 0 });
    expect(won.units.every(alive)).toBe(true);
    expect(buildPlayback(connected, won, premature)[0].label).toContain('归航信号');
  });

  it('rescues through round five and grants the first-lamp benefit once, including on replay and rewind', () => {
    const b = harbor();
    b.turn = 5;
    Object.assign(unit(b, 'liang'), { x: 9, y: 4 });
    Object.assign(unit(b, 'zhao'), { x: 9, y: 3, shield: 9 });
    Object.assign(unit(b, 'lan'), { x: 9, y: 7, shield: 1, hp: 9 });
    unit(b, 'brun').hp = 0;
    const rescue = battleReducer(b, use('liang', 'rescue'));
    expect(rescue.cache).toBe(true);
    expect(firstLight(rescue)).toBeUndefined();
    expect(battleReducer(rescue, { type: 'REWIND', index: 0 }).cache).toBe(false);
    expect(beaconAction(rescue, point(rescue, 'north'))).toContain('护盾');
    const north = battleReducer(rescue, use('zhao', 'north'));
    expect(firstLight(north)).toBe('north');
    expect(unit(north, 'zhao').shield).toBe(9);
    expect(unit(north, 'lan').shield).toBe(6);
    expect(unit(north, 'brun').hp).toBe(0);
    expect(beaconTideRows(north)).toEqual([8]);
    const replay = buildPlayback(rescue, north, use('zhao', 'north'));
    expect(replay[0].label).toContain('北引灯');
    expect(replay.at(-1)!.after.field).toEqual(north.field);
    expect(unit(replay.at(-1)!.after, 'lan').shield).toBe(6);
    const south = battleReducer(north, use('lan', 'south'));
    expect(unit(south, 'lan').hp).toBe(9);
    const rewind = battleReducer(south, { type: 'REWIND', index: 1 });
    expect(rewind.field?.opened).toEqual(['rescue']);
    expect(unit(rewind, 'lan').shield).toBe(1);
    const alternate = battleReducer(rewind, use('lan', 'south'));
    expect(firstLight(alternate)).toBe('south');
    expect(unit(alternate, 'lan').hp).toBe(17);
    expect(unit(alternate, 'brun').hp).toBe(0);
    expect(beaconTideRows(alternate)).toEqual([2]);
    expect(unit(battleReducer(alternate, use('zhao', 'north')), 'lan').shield).toBe(1);
    const expired = finishRound(b);
    expect(beaconState(expired, point(expired, 'rescue'))).toContain('错过');
    expect(battleReducer(expired, use('liang', 'rescue'))).toBe(expired);
  });

  for (const priority of ['ward', 'pump'] as const) {
    it('resolves alternating tides, shield absorption and post-tide care for ' + priority, () => {
      const b = harbor(priority);
      Object.assign(unit(b, 'lan'), { x: 6, y: 2, hp: 12, shield: 1 });
      Object.assign(unit(b, 'brun'), { x: 6, y: 5, hp: 9, shield: 0 });
      Object.assign(unit(b, 'lookout'), { x: 7, y: 2, hp: 8, shield: 0 });
      Object.assign(unit(b, 'liang'), { x: 7, y: 8, hp: 1, shield: 0 });
      expect(beaconTideRows(b)).toEqual([2, 8]);
      const even = finishRound(b);
      expect(unit(even, 'lan')).toMatchObject({ shield: 0, hp: 11 });
      expect(unit(even, 'brun').hp).toBe(priority === 'ward' ? 12 : 9);
      expect(unit(even, 'liang').hp).toBe(0);
      expect(unit(even, 'lookout').hp).toBe(3);
      expect(beaconTideRows(even)).toEqual([5]);
      const odd = finishRound(even);
      expect(unit(odd, 'brun').hp).toBe(priority === 'ward' ? 10 : 7);
      b.units[0].hp = 1;
      expect(finishRound(b).status).toBe('lost');
    });
  }

  it('reacts to first light, rescue, rising water and occupied reinforcement tiles', () => {
    const b = harbor();
    const jetty = unit(b, 'jetty'),
      lookout = unit(b, 'lookout');
    expect(enemyPlan(b, jetty).order.title).toBe('封锁绞盘');
    expect(enemyPlan(b, lookout).order.title).toBe('拦截北桥');
    expect(enemyPlan(b, lookout).destination.x).toBeGreaterThan(7);
    b.field!.opened.push('north', 'rescue');
    b.cache = true;
    expect(enemyPlan(b, jetty).order.title).toBe('退守塔下');
    expect(enemyPlan(b, lookout).order.title).toBe('回防灯塔');
    Object.assign(unit(b, 'zhao'), { x: 13, y: 3 });
    b.turn = 3;
    const next = finishRound(b);
    expect(next.reinforcements).toBe(true);
    expect(new Set(next.units.map(key)).size).toBe(next.units.length);
    const patrol = next.units.filter((u) => u.id.startsWith('beacon-east-'));
    expect(patrol).toHaveLength(2);
    expect(patrol.map((u) => enemyPlan(next, u).order.title)).toEqual(['驰援南引灯', '驰援南引灯']);
    next.field!.opened.push('south');
    expect(enemyPlan(next, patrol[0]).order.title).toBe('打断救生绞盘接应');
    expect(enemyPlan(next, patrol[1]).order.title).toBe('打断灯塔接应');
    next.field!.held = 1;
    expect(enemyPlan(next, patrol[0]).order.title).toBe('回防灯塔');
    expect(finishRound(next).units).toHaveLength(next.units.length);
  });

  for (const difficulty of ['story', 'standard'] as const) {
    it('keeps the last turn playable and ends a missed signal on ' + difficulty, () => {
      const b = harbor('pump', difficulty);
      expect(missionLimit(b)).toBe(difficulty === 'story' ? 14 : 10);
      b.turn = missionLimit(b);
      b.field!.opened.push('south', 'north');
      if (difficulty === 'standard') b.field!.held = 1;
      Object.assign(unit(b, 'lan'), { x: 11, y: 5 });
      expect(battleReducer(b, use('lan', 'signal')).status).toBe('won');
      expect(finishRound(b)).toMatchObject({ status: 'lost', reason: expect.stringContaining('浓雾') });
    });
    for (const priority of ['ward', 'pump'] as const) {
      it(
        'clears the harbor and rescues the crew with legal actions on ' + difficulty + ' / ' + priority,
        () => {
          let b = harbor(priority, difficulty);
          for (let i = 0; i < 400 && b.status === 'playing'; i++) {
            const next = battleReducer(b, planNext(b)!);
            expect(next).not.toBe(b);
            b = next;
          }
          expect(b.status, b.reason).toBe('won');
          expect(b.cache).toBe(true);
          expect(b.field!.opened.at(-1)).toBe('signal');
          expect(b.turn).toBeLessThanOrEqual(missionLimit(b));
        },
      );
    }
  }
});
