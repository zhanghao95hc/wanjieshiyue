import { describe, expect, it } from 'vitest';
import { battleReducer, createBattle } from './battle';
import { newCampaign } from './campaign';
import { buildPlayback } from './playback';
import { directExchange, exchangeExit, gridPoint, worldPoint } from './director';

describe('spatial battle director', () => {
  const exchange = () => {
    const b = createBattle(newCampaign(), 'training'), a = b.units.find(u => u.id === 'zhao')!, t = b.units.find(u => u.id === 'e1')!;
    t.x = a.x + 1; t.y = a.y; t.hp = t.maxHp = 100; a.accuracy = t.accuracy = 300; a.crit = t.crit = 0; a.speed = 30; t.speed = 7;
    const action = { type: 'COMBAT', id: a.id, target: t.id, mode: 'attack' } as const;
    const next = battleReducer(b, action), resolved = buildPlayback(b, next, action);
    return { b, next, resolved, directed: directExchange(resolved) };
  };
  it('uses square 2-metre ground cells and round-trips every cell centre', () => {
    for (let y = 0; y < 10; y++) for (let x = 0; x < 14; x++) {
      const p = worldPoint({ x, y }); expect(gridPoint(p.x, p.z)).toEqual({ x, y });
      expect(worldPoint({ x: x + 1, y }).x - p.x).toBe(worldPoint({ x, y: y + 1 }).z - p.z);
      expect(gridPoint(p.x + .99, p.z - .99)).toEqual({ x, y });
    }
    expect(gridPoint(-14.01, 0)).toBeNull(); expect(gridPoint(14, 0)).toBeNull();
  });
  it('holds pre-hit HP through camera entry and preserves attack, counter, follow-up order', () => {
    const { resolved, directed } = exchange();
    expect(directed.map(s => s.kind)).toEqual(['camera-in', 'strike', 'strike', 'strike', 'camera-out']);
    expect(directed[0].before).toEqual(directed[0].after);
    expect(directed.slice(1, -1).map(s => [s.actor, s.target, s.before, s.after])).toEqual(resolved.map(s => [s.actor, s.target, s.before, s.after]));
  });
  it('keeps the opening actor on the same side through a counterattack', () => {
    const { directed } = exchange();
    expect(directed.every(s => s.duel?.left === 'zhao' && s.duel.right === 'e1')).toBe(true);
    expect(directed[2].actor).toBe('e1');
  });
  it('skips to the return shot using the final resolved snapshot without rerolling combat', () => {
    const { b, next, directed } = exchange(), seed = next.seed, history = JSON.stringify(next.past);
    const exit = exchangeExit(directed, 1);
    expect(directed[exit].kind).toBe('camera-out');
    expect(directed[exit].before.units.map(u => u.hp)).toEqual(next.units.map(u => u.hp));
    expect(next.seed).toBe(seed); expect(JSON.stringify(next.past)).toBe(history); expect(b.units.find(u => u.id === 'e1')!.hp).toBe(100);
  });
  it('leaves movement and objective actions outside a duel', () => {
    const b = createBattle(newCampaign(), 'training'), action = { type: 'MOVE', id: 'zhao', x: 5, y: 3 } as const;
    const steps = buildPlayback(b, battleReducer(b, action), action);
    expect(directExchange(steps)).toBe(steps); expect(exchangeExit(steps, 0)).toBe(steps.length);
  });
  it('keeps a lethal reaction inside the close shot and returns only afterwards', () => {
    const b = createBattle(newCampaign(), 'training'), t = b.units.find(u => u.id === 'e1')!;
    t.x = 4; t.y = 3; t.hp = 1; b.units.find(u => u.id === 'zhao')!.accuracy = 300;
    const action = { type: 'COMBAT', id: 'zhao', target: 'e1', mode: 'attack' } as const;
    const steps = directExchange(buildPlayback(b, battleReducer(b, action), action));
    expect(steps.map(s => s.kind)).toEqual(['camera-in', 'strike', 'down', 'camera-out']);
    expect(steps.at(-1)!.after.units.find(u => u.id === 'e1')!.hp).toBe(0);
  });
});
