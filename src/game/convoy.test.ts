import { describe, expect, it } from 'vitest';
import { alive, battleReducer, convoyMarchAvailable, createBattle, rescuedCount } from './battle';
import { newCampaign } from './campaign';
import { buildPlayback } from './playback';
import { decodeSave, encodeSave } from './storage';
import type { Battle } from './types';

const clearBridge = () => {
  const b = createBattle(newCampaign(), 'bridge');
  b.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; });
  return b;
};
const unit = (b: Battle, id: string) => b.units.find(u => u.id === id)!;
const march = { type: 'ADVANCE_CONVOY' } as const;

describe('efficient convoy travel after clearing the battlefield', () => {
  it('evacuates both wagons in one order without spending hero actions, turns or supplies', () => {
    const before = clearBridge(), after = battleReducer(before, march);
    expect(convoyMarchAvailable(before)).toBe(true); expect(rescuedCount(after)).toBe(2);
    expect(after.turn).toBe(before.turn); expect(after.seed).toBe(before.seed);
    expect(after.units.filter(u => u.side === 'ally')).toEqual(before.units.filter(u => u.side === 'ally'));
    expect(after.status).toBe('playing'); expect(after.device).toBe(false); expect(after.cache).toBe(false);
    expect(convoyMarchAvailable(after)).toBe(false); expect(after.past).toHaveLength(1);
    expect(unit(before, 'wagon1').x).toBe(4); expect(unit(after, 'wagon1').x).toBe(12);
  });
  it('works even when all heroes have already acted and nobody is adjacent to the wagons', () => {
    const b = clearBridge();
    b.units.filter(u => u.side === 'ally').forEach((u, i) => { u.acted = true; u.x = i + 1; u.y = 1; });
    const after = battleReducer(b, march);
    expect(rescuedCount(after)).toBe(2); expect(after.units.filter(u => u.side === 'ally').every(u => u.acted)).toBe(true);
  });
  it('passes friendly units at the exit without overlapping any living units', () => {
    const b = clearBridge(); unit(b, 'zhao').x = 12; unit(b, 'zhao').y = 4; unit(b, 'harry').x = 13; unit(b, 'harry').y = 4;
    const after = battleReducer(b, march), positions = after.units.filter(alive).map(u => `${u.x},${u.y}`);
    expect(rescuedCount(after)).toBe(2); expect(new Set(positions).size).toBe(positions.length);
    expect(unit(after, 'zhao').x).toBe(12); expect(unit(after, 'harry').x).toBe(13);
  });
  it('moves the leading wagon first when both wagons share one road lane', () => {
    const b = clearBridge(); unit(b, 'wagon2').x = 5; unit(b, 'wagon2').y = 4;
    expect(rescuedCount(battleReducer(b, march))).toBe(2);
  });
  it('remains unavailable while any enemy lives, during enemy playback or on the training map', () => {
    const b = clearBridge(), enemy = unit(b, 'e5'); enemy.hp = 1; enemy.disarm = 1; enemy.root = 1;
    expect(convoyMarchAvailable(b)).toBe(false); expect(battleReducer(b, march)).toBe(b);
    enemy.hp = 0; b.phase = 'enemy'; expect(battleReducer(b, march)).toBe(b);
    const training = createBattle(newCampaign(), 'training'); training.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; });
    expect(battleReducer(training, march)).toBe(training);
  });
  it('stops at real obstacles and does not add a checkpoint for a completely blocked order', () => {
    const b = clearBridge(); unit(b, 'wagon1').x = 10; unit(b, 'wagon1').y = 8; unit(b, 'wagon2').escaped = true;
    const after = battleReducer(b, march);
    expect(unit(after, 'wagon1').x).toBe(11); expect(unit(after, 'wagon1').escaped).toBe(false);
    expect(battleReducer(after, march)).toBe(after);
  });
  it('keeps each real movement in the animation queue and allows one rewind to restore both wagons', () => {
    const before = clearBridge(), after = battleReducer(before, march), steps = buildPlayback(before, after, march);
    expect(steps.map(s => s.kind)).toEqual(['move', 'move']);
    expect(new Set(steps.map(s => s.actor))).toEqual(new Set(['wagon1', 'wagon2']));
    expect(steps.every(s => s.path!.at(-1)!.x === 12)).toBe(true);
    expect(unit(steps[0].after, steps[0].actor!).escaped).toBe(true);
    expect(unit(steps[1].before, steps[0].actor!).escaped).toBe(true);
    const restored = battleReducer(after, { type: 'REWIND', index: 0 });
    expect(restored.units).toEqual(before.units); expect(restored.turn).toBe(before.turn); expect(restored.rewinds).toBe(2);
    const c = newCampaign(); c.stage = 'battle'; c.battle = after;
    expect(decodeSave(encodeSave(c))!.battle).toEqual(after);
  });
  it('does not cancel future reinforcements or advance their scheduled turn', () => {
    const b = clearBridge(); b.turn = 4;
    const after = battleReducer(b, march);
    expect(after.turn).toBe(4); expect(after.reinforcements).toBe(false);
    const later = battleReducer(battleReducer(after, { type: 'END_TURN' }), { type: 'ENEMY_STEP' });
    expect(later.turn).toBe(5); expect(later.reinforcements).toBe(true);
    expect(later.units.filter(u => u.side === 'enemy' && alive(u))).toHaveLength(2);
  });
  it('finishes an empty enemy phase in one step instead of waiting on dead enemy slots', () => {
    const b = clearBridge(), enemyPhase = battleReducer(b, { type: 'END_TURN' });
    const after = battleReducer(enemyPhase, { type: 'ENEMY_STEP' });
    expect(after.phase).toBe('player'); expect(after.turn).toBe(b.turn + 1);
    expect(unit(after, 'wagon1').x).toBe(unit(b, 'wagon1').x + 1);
  });
  it('skips dead slots but still resolves only one living enemy per step', () => {
    const b = clearBridge(); unit(b, 'e5').hp = 30; b.phase = 'enemy';
    const next = battleReducer(b, { type: 'ENEMY_STEP' });
    expect(next.cursor).toBe(5); expect(next.phase).toBe('enemy'); expect(next.turn).toBe(1);
    expect(battleReducer(next, { type: 'ENEMY_STEP' }).turn).toBe(2);
  });
});
