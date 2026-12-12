import { describe, expect, it } from 'vitest';
import { actionRange, displayedRanges } from './ranges';
import { battleReducer, createBattle, key, targetLegal, threatCells } from './battle';
import { newCampaign } from './campaign';
import { COLS, ROWS, terrainAt } from './data';

const setup = (mission: 'training' | 'bridge' = 'training') => createBattle(newCampaign(), mission);

describe('ranges shown to the player match legal actions', () => {
  for (const mission of ['training', 'bridge'] as const) it(`shows movement and future attack separately on ${mission}`, () => {
    const b = setup(mission), actor = b.units.find(u => u.id === 'zhao')!;
    const { move, attack } = displayedRanges(b, actor, 'move');
    expect(move.size).toBeGreaterThan(1);
    expect([...attack].some(k => !move.has(k))).toBe(true);
    for (const k of [...move.keys(), ...attack]) {
      const [x, y] = k.split(',').map(Number);
      expect(['water', 'wall']).not.toContain(terrainAt(mission, x, y));
    }
    const destination = [...move.keys()].find(k => k !== key(actor))!.split(',').map(Number);
    const moved = battleReducer(b, { type: 'MOVE', id: actor.id, x: destination[0], y: destination[1] });
    const next = displayedRanges(moved, moved.units.find(u => u.id === actor.id), 'move');
    expect(next.move.size).toBe(0);
    expect(next.attack).toEqual(actionRange(moved, moved.units.find(u => u.id === actor.id)!, 'attack'));
  });

  it('shows exactly the current legal enemy targets, including minimum range and blocked sight', () => {
    const b = setup('bridge'), actor = b.units.find(u => u.id === 'natasha')!;
    const range = actionRange(b, actor, 'attack');
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      if (['water', 'wall'].includes(terrainAt(b.mission, x, y))) continue;
      const target = { ...b.units.find(u => u.side === 'enemy')!, x, y };
      expect(range.has(key(target)), `${x},${y}`).toBe(targetLegal(b, actor, target, 'attack'));
    }
    expect(range.has(key(actor))).toBe(false);
    expect(range.has(`${actor.x + 1},${actor.y}`)).toBe(false);
    expect(displayedRanges(b, actor, 'attack').move.size).toBe(0);
  });

  it('includes each currently legal enemy in the highlighted range on both maps', () => {
    for (const mission of ['training', 'bridge'] as const) {
      const b = setup(mission);
      for (const actor of b.units.filter(u => u.side === 'ally')) for (const mode of ['attack', 'skill'] as const) {
        const range = actionRange(b, actor, mode);
        for (const target of b.units) if (targetLegal(b, actor, target, mode)) expect(range.has(key(target))).toBe(true);
      }
    }
  });

  it('does not advertise unavailable charges, broken weapons or disarmed physical attacks', () => {
    const b = setup(), actor = b.units.find(u => u.id === 'zhao')!;
    actor.skills = 0; expect(actionRange(b, actor, 'skill').size).toBe(0);
    actor.durability = 0; expect(actionRange(b, actor, 'attack').size).toBe(0);
    actor.durability = 30; actor.disarm = 1; expect(actionRange(b, actor, 'attack').size).toBe(0);
    b.units.filter(u => u.side === 'enemy').forEach(u => { u.durability = 0; });
    expect(threatCells(b).size).toBe(0);
  });

  it('keeps nonweapon healing available and includes allied convoys', () => {
    const b = setup('bridge'), actor = b.units.find(u => u.id === 'brun')!, wagon = b.units.find(u => u.id === 'wagon1')!;
    actor.x = wagon.x - 1; actor.y = wagon.y; actor.durability = 0; actor.disarm = 1;
    expect(targetLegal(b, actor, wagon, 'skill')).toBe(true);
    expect(actionRange(b, actor, 'skill').has(key(wagon))).toBe(true);
    actor.skills = 0; expect(actionRange(b, actor, 'skill').size).toBe(0);
  });

  it('hides ally action ranges once spent or during enemy playback', () => {
    const b = setup(), actor = b.units.find(u => u.id === 'lan')!;
    actor.acted = true; expect(displayedRanges(b, actor, 'move').move.size).toBe(0);
    expect(displayedRanges(b, actor, 'attack').attack.size).toBe(0);
    actor.acted = false; b.phase = 'enemy';
    expect(displayedRanges(b, actor, 'skill').attack.size).toBe(0);
  });
});
