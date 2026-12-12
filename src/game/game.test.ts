import { describe, expect, it } from 'vitest';
import { battleReducer, createBattle, distance, forecast, movement, rescuedCount, targetLegal } from './battle';
import { campaignReducer, newCampaign } from './campaign';
import { HERO_IDS, TOKEN_ANCHORS, tokenFrame } from './data';
import { decodeSave, encodeSave } from './storage';
import type { Battle, Campaign } from './types';
import { planNext } from '../../tests/strategy';

const training = () => createBattle(newCampaign(), 'training');
const bridge = () => createBattle(newCampaign(), 'bridge');
const unit = (b: Battle, id: string) => b.units.find(u => u.id === id)!;
function enemyRound(b: Battle) { let result = battleReducer(b, { type: 'END_TURN' }); for (let i = 0; i < 35 && result.phase === 'enemy' && result.status === 'playing'; i++) result = battleReducer(result, { type: 'ENEMY_STEP' }); return result; }
function play(b: Battle) { const actions = []; for (let i = 0; i < 1000 && b.status === 'playing'; i++) { const next = planNext(b); if (!next) break; const after = battleReducer(b, next); if (after === b) throw new Error(`Illegal bot action ${JSON.stringify(next)}`); actions.push(next); b = after; } return { battle: b, actions }; }

describe('movement and action integrity', () => {
  it('never places a ground unit on the river, but allows the real stone bridge', () => {
    const b = bridge(), z = unit(b, 'zhao'); z.x = 5; z.y = 3;
    const positions = movement(b, z); expect(positions.has('6,3')).toBe(false); expect(positions.has('7,4')).toBe(true);
    expect(battleReducer(b, { type: 'MOVE', id: 'zhao', x: 6, y: 3 })).toBe(b);
  });
  it('blocks occupied destinations and enemy crossings', () => {
    const b = training(); expect(movement(b, unit(b, 'lan')).has('3,3')).toBe(false);
    expect(battleReducer(b, { type: 'MOVE', id: 'lan', x: 7, y: 4 })).toBe(b);
  });
  it('allows one move, cancellation before a consequential action, and rejects a second move', () => {
    const b = training(), moved = battleReducer(b, { type: 'MOVE', id: 'zhao', x: 5, y: 3 });
    expect(unit(moved, 'zhao').x).toBe(5); expect(unit(b, 'zhao').x).toBe(3);
    expect(battleReducer(moved, { type: 'MOVE', id: 'zhao', x: 6, y: 3 })).toBe(moved);
    const cancel = battleReducer(moved, { type: 'CANCEL_MOVE', id: 'zhao' }); expect(unit(cancel, 'zhao').x).toBe(3);
  });
  it('closes cancellation after another character commits an action', () => {
    let b = battleReducer(training(), { type: 'MOVE', id: 'zhao', x: 5, y: 3 });
    b = battleReducer(b, { type: 'WAIT', id: 'harry' }); expect(unit(b, 'zhao').start).toBeNull();
  });
  it('does not allow acting twice or input during the enemy phase', () => {
    let b = battleReducer(training(), { type: 'WAIT', id: 'zhao' }); expect(battleReducer(b, { type: 'WAIT', id: 'zhao' })).toBe(b);
    b = battleReducer(b, { type: 'END_TURN' }); expect(battleReducer(b, { type: 'POTION', id: 'lan' })).toBe(b);
  });
});
describe('visible combat rules', () => {
  it('predicts ranged attacks without a melee counter', () => { const b = training(), h = unit(b, 'harry'), e = unit(b, 'e1'); e.x = h.x + 2; e.y = h.y; expect(targetLegal(b, h, e, 'attack')).toBe(true); expect(forecast(b, h, e, 'attack').counter).toBeNull(); });
  it('shows a follow-up only with a four-speed advantage and enough durability', () => { const b = training(), h = unit(b, 'natasha'), e = unit(b, 'e1'); expect(forecast(b, h, e, 'attack').hits).toBe(2); h.durability = 1; expect(forecast(b, h, e, 'attack').hits).toBe(1); expect(forecast(b, h, e, 'skill').hits).toBe(1); });
  it('applies disarm immediately and prevents the physical counter', () => {
    const b = training(), h = unit(b, 'harry'), e = unit(b, 'e1'); e.x = h.x + 1; e.y = h.y; e.hp = 100; e.maxHp = 100; h.accuracy = 200; h.crit = 0; e.luck = 99;
    const after = battleReducer(b, { type: 'COMBAT', id: h.id, target: e.id, mode: 'skill' });
    expect(unit(after, e.id).disarm).toBe(1); expect(unit(after, h.id).hp).toBe(h.hp); expect(unit(after, h.id).skills).toBe(h.skills - 1);
  });
  it('does not disarm a magical attacker', () => {
    const b = training(), h = unit(b, 'harry'), e = unit(b, 'e3'); e.x = h.x + 2; e.y = h.y; e.hp = 100; e.maxHp = 100; h.accuracy = 200;
    const after = battleReducer(b, { type: 'COMBAT', id: h.id, target: e.id, mode: 'skill' }); expect(unit(after, e.id).disarm).toBe(0);
  });
  it('roots a target for its next action, then releases it', () => {
    const b = training(), h = unit(b, 'natasha'), e = unit(b, 'e1'); e.x = h.x + 3; e.y = h.y; e.hp = 100; e.maxHp = 100; h.accuracy = 200;
    let after = battleReducer(b, { type: 'COMBAT', id: h.id, target: e.id, mode: 'skill' }); expect(movement(after, unit(after, e.id)).size).toBe(1);
    after = enemyRound(after); expect(unit(after, e.id).x).toBe(e.x); expect(unit(after, e.id).root).toBe(0);
  });
  it('heals a convoy and places a shield without exceeding max health', () => {
    const b = bridge(), h = unit(b, 'brun'), w = unit(b, 'wagon1'); h.x = w.x - 1; h.y = w.y; w.hp = 30;
    expect(forecast(b, h, w, 'skill').damage).toBe(2);
    const after = battleReducer(b, { type: 'COMBAT', id: h.id, target: w.id, mode: 'skill' }); expect(unit(after, w.id).hp).toBe(32); expect(unit(after, w.id).shield).toBe(4);
  });
  it('never allows a normal friendly-fire or a negative potion inventory', () => { const b = training(); expect(targetLegal(b, unit(b, 'zhao'), unit(b, 'lan'), 'attack')).toBe(false); const h = unit(b, 'lan'); h.hp = 10; h.potions = 0; expect(battleReducer(b, { type: 'POTION', id: 'lan' })).toBe(b); });
});
describe('rewind and saves', () => {
  it('restores movement, health, inventory, experience and seed, while consuming one rewind', () => {
    const b = training(); unit(b, 'lan').hp = 10;
    const healed = battleReducer(b, { type: 'POTION', id: 'lan' }); const result = battleReducer(healed, { type: 'REWIND', index: 0 });
    expect(unit(result, 'lan').hp).toBe(10); expect(unit(result, 'lan').potions).toBe(2); expect(result.seed).toBe(b.seed); expect(result.rewinds).toBe(2); expect(result.past).toHaveLength(0);
  });
  it('repeats the same combat roll after rewind instead of rerolling', () => {
    const b = training(), h = unit(b, 'harry'), e = unit(b, 'e1'); e.x = h.x + 2; e.y = h.y;
    const action = { type: 'COMBAT', id: 'harry', target: 'e1', mode: 'attack' } as const;
    const first = battleReducer(b, action), back = battleReducer(first, { type: 'REWIND', index: 0 }), second = battleReducer(back, action);
    expect(second.seed).toBe(first.seed); expect(second.units.map(u => [u.hp, u.durability, u.xp])).toEqual(first.units.map(u => [u.hp, u.durability, u.xp]));
  });
  it('permits a rewind after the commander is killed during enemy playback', () => {
    const b = training(), l = unit(b, 'lan'); l.hp = 1; l.def = 0; l.res = 0; unit(b, 'e1').x = l.x + 1; unit(b, 'e1').y = l.y; unit(b, 'e1').accuracy = 300;
    let after = battleReducer(b, { type: 'END_TURN' }); after = battleReducer(after, { type: 'ENEMY_STEP' }); expect(after.status).toBe('lost');
    const restored = battleReducer(after, { type: 'REWIND', index: 0 }); expect(restored.status).toBe('playing'); expect(restored.phase).toBe('player'); expect(unit(restored, 'lan').hp).toBe(1);
  });
  it('round-trips a real battle including its rewind history and rejects malformed saves', () => {
    const c = newCampaign(); c.stage = 'battle'; c.battle = battleReducer(training(), { type: 'WAIT', id: 'zhao' });
    expect(decodeSave(encodeSave(c))).toEqual(c); expect(decodeSave('{invalid')).toBeNull();
    const broken = structuredClone(c); unit(broken.battle!, 'lan').x = 100; expect(decodeSave(encodeSave(broken))).toBeNull();
  });
});
describe('escort mission consequences', () => {
  it('moves a real wagon through an active escort action and restores it on rewind', () => {
    const b = bridge(), l = unit(b, 'lan'), w = unit(b, 'wagon1'); l.x = 4; l.y = 3; unit(b, 'e1').hp = 0;
    const next = battleReducer(b, { type: 'INTERACT', id: 'lan', what: 'escort', target: w.id }); expect(unit(next, w.id).x).toBe(7);
    const back = battleReducer(next, { type: 'REWIND', index: 0 }); expect(unit(back, w.id).x).toBe(4);
  });
  it('never silently overlaps units while the wagon advances through allies', () => {
    const b = bridge(), l = unit(b, 'lan'); l.x = 4; l.y = 3; unit(b, 'e1').hp = 0; unit(b, 'zhao').x = 7; unit(b, 'zhao').y = 4;
    const next = battleReducer(b, { type: 'INTERACT', id: 'lan', what: 'escort', target: 'wagon1' }); expect(unit(next, 'wagon1').x).toBe(6);
  });
  it('requires both a rescued wagon and the ledger commander at the east exit', () => {
    const b = bridge(), l = unit(b, 'lan'); l.x = 12; l.y = 4;
    expect(battleReducer(b, { type: 'INTERACT', id: 'lan', what: 'exit' })).toBe(b);
    unit(b, 'wagon1').escaped = true; expect(battleReducer(b, { type: 'INTERACT', id: 'lan', what: 'exit' }).status).toBe('won');
  });
  it('lets Natasha disable the device at range two, and prevents repeat rewards', () => {
    const b = bridge(), h = unit(b, 'natasha'); h.x = 9; h.y = 3;
    const next = battleReducer(b, { type: 'INTERACT', id: h.id, what: 'device' }); expect(next.device).toBe(true); expect(unit(next, h.id).xp).toBe(20);
    const later = enemyRound(next); expect(battleReducer(later, { type: 'INTERACT', id: h.id, what: 'device' })).toBe(later);
  });
  it('starts the telegraphed bridge pulse on turn seven and stops it when disabled', () => {
    const b = bridge(); b.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; }); b.turn = 6; const z = unit(b, 'zhao'); z.x = 6; z.y = 4;
    const pulsed = enemyRound(b); expect(unit(pulsed, 'zhao').hp).toBe(z.hp - 5);
    b.device = true; expect(unit(enemyRound(b), 'zhao').hp).toBe(z.hp);
  });
  it('warns one turn before reinforcements, which do not attack on arrival', () => {
    let b = bridge(); b.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; }); b.turn = 3;
    b = enemyRound(b); expect(b.turn).toBe(4); expect(b.logs.some(l => l.text.includes('侦察预警'))).toBe(true);
    b = enemyRound(b); expect(b.turn).toBe(5); expect(b.units.filter(u => u.id.startsWith('r'))).toHaveLength(2); expect(b.phase).toBe('player');
  });
});
describe('academy choices and consistent token proportions', () => {
  it('limits teaching to two people and transfers real growth into the next mission', () => {
    let c: Campaign = { ...newCampaign(), stage: 'camp' };
    c = campaignReducer(c, { type: 'FOCUS', hero: 'harry', focus: 'guard' }); c = campaignReducer(c, { type: 'TEACH', hero: 'harry' }); c = campaignReducer(c, { type: 'TEACH', hero: 'zhao' });
    expect(campaignReducer(c, { type: 'TEACH', hero: 'natasha' })).toBe(c);
    const fresh = bridge(), trained = createBattle(c, 'bridge'); expect(unit(trained, 'harry').maxHp).toBe(unit(fresh, 'harry').maxHp + 4); expect(unit(trained, 'zhao').power).toBe(unit(fresh, 'zhao').power + 2);
  });
  it('records choices once, spends activity budget, and applies battle support', () => {
    let c: Campaign = { ...newCampaign(), stage: 'camp' };
    c = campaignReducer(c, { type: 'EVENT', id: 'harry-zhao', choice: 1 }); expect(c.supply).toBe(2); expect(c.activities).toBe(2);
    expect(campaignReducer(c, { type: 'EVENT', id: 'harry-zhao', choice: 0 })).toBe(c); expect(createBattle(c, 'bridge').support).toContain('harry-zhao:guard');
  });
  it('uses identical human body height and foot baseline, independently of atlas padding', () => {
    for (const [id, a] of Object.entries(TOKEN_ANCHORS)) {
      const f = tokenFrame(id as never), h = parseFloat(f.height) / 100, bottom = parseFloat(f.bottom) / 100;
      expect(h * (a.feet - a.head) / a.size).toBeCloseTo(1.25, 6);
      expect(1 - bottom - h * (1 - a.feet / a.size)).toBeCloseTo(.78, 6);
    }
  });
});
describe('complete playable campaigns with legal actions', () => {
  for (const difficulty of ['standard', 'story'] as const) it(`clears both maps, rescues both convoys and earns all optional objectives on ${difficulty}`, () => {
    let c: Campaign = { ...newCampaign(difficulty), stage: 'battle' }; c.battle = createBattle(c, 'training');
    const first = play(c.battle); expect(first.battle.status, first.battle.reason).toBe('won');
    c.battle = first.battle; c = campaignReducer(c, { type: 'REPORT_NEXT' }); const rewarded = c.gold;
    c = campaignReducer(c, { type: 'REPORT_NEXT' }); expect(c.stage).toBe('camp'); expect(c.gold).toBe(rewarded);
    c = campaignReducer(c, { type: 'TEACH', hero: 'zhao' }); c = campaignReducer(c, { type: 'TEACH', hero: 'harry' });
    for (const id of ['harry-zhao', 'hermione-liang', 'natasha-brun']) c = campaignReducer(c, { type: 'EVENT', id, choice: 0 });
    c = campaignReducer(c, { type: 'DEPART' }); c = campaignReducer(c, { type: 'START_MISSION' });
    const second = play(c.battle!); expect(second.battle.status, second.battle.logs.slice(-8).map(l => l.text).join('\n')).toBe('won');
    expect(rescuedCount(second.battle)).toBe(2); expect(second.battle.device).toBe(true); expect(second.battle.cache).toBe(true);
    expect(second.actions.some(a => a.type === 'COMBAT')).toBe(true); expect(second.actions.some(a => a.type === 'INTERACT')).toBe(true);
    expect(HERO_IDS.every(id => !!unit(second.battle, id))).toBe(true); expect(distance(unit(second.battle, 'lan'), { x: 12, y: 4 })).toBeLessThanOrEqual(1);
  });
});
