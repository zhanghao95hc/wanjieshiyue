import { afterEach, describe, expect, it, vi } from 'vitest';
import { alive, attackSpeed, battleReducer, createBattle, forecast, pulseTurn, reinforcementTurn, supportFor } from './battle';
import { campaignReducer, newCampaign } from './campaign';
import { projectCombat } from './combat-projection';
import { endingLines } from './data';
import { decodeSave, encodeSave, loadGame, recoverySaves, saveGame } from './storage';
import type { Battle, Campaign } from './types';

const campaign = () => { const c = newCampaign(); c.stage = 'battle'; c.battle = createBattle(c, 'training'); return c; };
const unit = (b: Battle, id: string) => b.units.find(u => u.id === id)!;
const round = (b: Battle) => { let next = battleReducer(b, { type: 'END_TURN' }); for (let i = 0; i < 35 && next.phase === 'enemy' && next.status === 'playing'; i++) next = battleReducer(next, { type: 'ENEMY_STEP' }); return next; };
afterEach(() => vi.unstubAllGlobals());

describe('recoverable save import', () => {
  for (const [name, corrupt] of [
    ['null log', (c: Campaign) => { c.battle!.logs = [null as never]; }],
    ['invalid visual coordinates', (c: Campaign) => { c.battle!.logs[0].visual = { kind: 'move', actor: 'zhao', from: { x: 3, y: 3 }, to: { x: -1, y: 4 } }; }],
    ['unknown visual actor', (c: Campaign) => { c.battle!.logs[0].visual = { kind: 'wait', actor: 'missing' }; }],
    ['invalid move cancellation point', (c: Campaign) => { unit(c.battle!, 'zhao').start = { x: 200, y: 2 }; }],
    ['inverted range', (c: Campaign) => { unit(c.battle!, 'harry').range = [3, 1]; }],
    ['invalid result', (c: Campaign) => { c.stage = 'report'; c.result = {} as never; }],
    ['invalid checkpoint', (c: Campaign) => { c.battle!.past = [{ label: 'broken', core: {} as never }]; }],
    ['unbounded stats', (c: Campaign) => { unit(c.battle!, 'lan').move = 1000; }],
  ] as const) it(`rejects ${name} before rendering`, () => { const c = campaign(); corrupt(c); expect(decodeSave(encodeSave(c))).toBeNull(); });
  it('loads original version-one files without adding fields or changing progress', () => {
    const c = campaign(); delete c.battle!.tactics; c.battle!.units.forEach(u => { delete u.strength; delete u.training; });
    expect(decodeSave(JSON.stringify({ format: 'worlds-oath', version: 1, state: c }))).toEqual(c);
    expect(pulseTurn(c.battle!)).toBe(7); expect(reinforcementTurn(c.battle!)).toBe(5);
  });
  it('keeps three valid backups and recovers from a damaged autosave without touching manual saves', () => {
    const data = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
    const c = campaign(); expect(saveGame(c, true)).toBe(true);
    for (let i = 0; i < 5; i++) expect(saveGame({ ...c, gold: 100 + i })).toBe(true);
    expect(recoverySaves()).toHaveLength(3); expect(recoverySaves().map(s => s.gold)).toEqual([103, 102, 101]);
    data.set('worlds-oath.prologue.v1.auto', '{broken'); expect(loadGame()!.gold).toBe(103); expect(loadGame(true)!.gold).toBe(100);
    const bad = campaign(); bad.battle!.logs = [null as never]; expect(saveGame(bad)).toBe(false); expect(recoverySaves()).toHaveLength(3);
  });
  it('retains exact dialogue progress and read state across a save round trip', () => {
    let c = { ...newCampaign(), stage: 'trainingIntro' as const };
    c = campaignReducer(c, { type: 'STORY_PROGRESS', id: 'trainingIntro', index: 2 }) as typeof c;
    expect(decodeSave(encodeSave(c))!.storyProgress?.trainingIntro).toBe(2);
    c = campaignReducer(c, { type: 'STORY_PROGRESS', id: 'trainingIntro', index: 3, done: true }) as typeof c;
    expect(decodeSave(encodeSave(c))!.readStories).toContain('trainingIntro');
  });
});

describe('combat explanation agrees with actual resolution', () => {
  it('projects attack, counter and follow-up with shield absorption, without rerolling', () => {
    const b = createBattle(newCampaign(), 'training'), a = unit(b, 'natasha'), t = unit(b, 'e2'); a.x = 7; a.y = 6;
    a.accuracy = t.accuracy = 200; a.crit = t.crit = 0; a.luck = t.luck = 99; t.shield = 4; a.shield = 3;
    const seed = b.seed, projection = projectCombat(b, a, t, 'attack');
    expect(b.seed).toBe(seed); expect(projection.sequence.map(s => s.label)).toEqual(['先手', '反击', '追击']);
    const after = battleReducer(b, { type: 'COMBAT', id: a.id, target: t.id, mode: 'attack' });
    expect(projection.actorHp).toBe(unit(after, a.id).hp); expect(projection.targetHp).toBe(unit(after, t.id).hp); expect(projection.targetShield).toBe(unit(after, t.id).shield);
  });
  it('stops the projection after a first-strike kill and shows no false counter risk', () => {
    const b = createBattle(newCampaign(), 'training'), a = unit(b, 'zhao'), t = unit(b, 'e1'); a.x = 6; a.y = 4; a.accuracy = 200; t.hp = 1;
    const p = projectCombat(b, a, t, 'attack'); expect(p.sequence).toHaveLength(1); expect(p.actorHp).toBe(a.hp); expect(p.lethalRisk).toBe(false);
  });
  it('treats a failed disarm as a real counter branch and projects self-healing consistently', () => {
    const b = createBattle(newCampaign(), 'training'), a = unit(b, 'harry'), t = unit(b, 'e1'); a.x = 6; a.y = 4; a.accuracy = 0; a.hp = 1;
    const p = projectCombat(b, a, t, 'skill'); expect(p.conditionalCounter).toBe(true); expect(p.lethalRisk).toBe(true);
    const l = unit(b, 'lan'); l.hp = 5; const heal = projectCombat(b, l, l, 'skill'); expect(heal.actorHp).toBe(17); expect(heal.targetHp).toBe(17);
  });
  it('gives armor breaking a real role and restores enemy armor after its action', () => {
    const b = createBattle(newCampaign(), 'training'), a = unit(b, 'zhao'), t = unit(b, 'e1'); a.x = 6; a.y = 4; a.accuracy = 200; t.hp = t.maxHp = 100; t.luck = 99;
    const basic = forecast(b, a, t, 'attack'), skill = forecast(b, a, t, 'skill'); expect(skill.damage).toBeGreaterThan(basic.damage * basic.hits);
    const next = battleReducer(b, { type: 'COMBAT', id: a.id, target: t.id, mode: 'skill' }); expect(unit(next, t.id).armorBreak).toBe(1);
    expect(unit(round(next), t.id).armorBreak).toBe(0);
  });
  it('applies cover equally to both sides and keeps attack training out of load reduction', () => {
    const b = createBattle(newCampaign(), 'bridge'), a = unit(b, 'natasha'), t = unit(b, 'e3');
    a.accuracy = 60; t.x = 10; t.y = 7; const open = forecast(b, a, t, 'attack'); t.x = 11; const cover = forecast(b, a, t, 'attack');
    expect(cover.damage).toBe(open.damage - 2); expect(cover.hit).toBe(open.hit - 10);
    const c: Campaign = { ...newCampaign(), stage: 'camp' }, trained = campaignReducer(c, { type: 'TEACH', hero: 'zhao' });
    expect(attackSpeed(unit(createBattle(trained, 'bridge'), 'zhao'))).toBe(attackSpeed(unit(createBattle(c, 'bridge'), 'zhao')));
  });
});

describe('academy tradeoffs and encounter pacing', () => {
  it('offers distinct hit or defense support without giving either option free supplies', () => {
    const c: Campaign = { ...newCampaign(), stage: 'camp' };
    for (const id of ['harry-zhao', 'natasha-brun']) {
      const variants = [0, 1].map(choice => campaignReducer(c, { type: 'EVENT', id, choice }));
      expect(variants.map(v => v.supply)).toEqual([2, 2]);
      const bonuses = variants.map(v => { const b = createBattle(v, 'bridge'), a = unit(b, id === 'harry-zhao' ? 'harry' : 'natasha'), partner = unit(b, id === 'harry-zhao' ? 'zhao' : 'brun'); partner.x = a.x + 1; partner.y = a.y; return supportFor(b, a); });
      expect(bonuses[0]).not.toEqual(bonuses[1]); expect(bonuses.every(v => v.hit + v.defense > 0)).toBe(true);
    }
  });
  it('spends real workshop resources, caps preparations, and grants the promised battle effects', () => {
    let c: Campaign = { ...newCampaign(), stage: 'camp', gold: 200, supply: 4 };
    c = campaignReducer(c, { type: 'PREPARE', item: 'barrier' }); c = campaignReducer(c, { type: 'PREPARE', item: 'scout' });
    expect(c.gold).toBe(70); expect(c.supply).toBe(0); expect(c.activities).toBe(3);
    expect(campaignReducer(c, { type: 'RESTOCK' })).toBe(c); expect(campaignReducer(c, { type: 'PREPARE', item: 'scout' })).toBe(c);
    const b = createBattle(c, 'bridge'); expect(b.units.filter(u => u.side !== 'enemy').every(u => u.shield === 4)).toBe(true); expect(pulseTurn(b)).toBe(5);
  });
  it('enhances healing or skill endurance through guard training', () => {
    let c: Campaign = { ...newCampaign(), stage: 'camp' };
    for (const hero of ['brun', 'zhao'] as const) { c = campaignReducer(c, { type: 'FOCUS', hero, focus: 'guard' }); c = campaignReducer(c, { type: 'TEACH', hero }); }
    const b = createBattle(c, 'bridge'), brun = unit(b, 'brun'), wagon = unit(b, 'wagon2'); brun.x = wagon.x - 1; brun.y = wagon.y; wagon.hp = 1;
    expect(forecast(b, brun, wagon, 'skill').damage).toBe(12); expect(forecast(b, brun, wagon, 'skill').effect).toBe('护盾8'); expect(unit(b, 'zhao').maxSkills).toBe(3);
  });
  it('telegraphs a crossing response before it spawns and preserves the schedule through rewind', () => {
    const b = createBattle(newCampaign(), 'bridge'), moved = battleReducer(b, { type: 'MOVE', id: 'zhao', x: 6, y: 4 });
    expect(reinforcementTurn(moved)).toBe(2); expect(moved.tactics?.warned).toBe(true); expect(moved.logs.some(l => l.text.includes('侦察预警'))).toBe(true);
    expect(moved.units.filter(u => u.side === 'enemy')).toHaveLength(5);
    const back = battleReducer(moved, { type: 'REWIND', index: 0 }); expect(reinforcementTurn(back)).toBe(5); expect(back.tactics?.warned).toBe(false);
    moved.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; }); const after = round(moved);
    expect(after.turn).toBe(2); expect(after.phase).toBe('player'); expect(after.units.filter(u => u.side === 'enemy' && alive(u))).toHaveLength(2);
  });
  it('starts the new pulse on turn three, consumes shields first, and honors scouting delay', () => {
    const b = createBattle(newCampaign(), 'bridge'); b.turn = 2; b.units.filter(u => u.side === 'enemy').forEach(u => { u.hp = 0; });
    const z = unit(b, 'zhao'); z.x = 6; z.y = 4; z.shield = 4;
    const after = round(b); expect(unit(after, 'zhao').hp).toBe(z.hp - 1); expect(unit(after, 'zhao').shield).toBe(0);
    b.tactics!.pulseTurn = 5; expect(unit(round(b), 'zhao').hp).toBe(z.hp);
  });
  it('restores provisional crossing alerts when an uncommitted move is cancelled', () => {
    const b = createBattle(newCampaign(), 'bridge'), moved = battleReducer(b, { type: 'MOVE', id: 'zhao', x: 6, y: 4 });
    const cancelled = battleReducer(moved, { type: 'CANCEL_MOVE', id: 'zhao' }); expect(reinforcementTurn(cancelled)).toBe(5); expect(cancelled.tactics?.warned).toBe(false);
  });
  it('trades one conversation opportunity for resources and prevents repeat fundraising', () => {
    const c: Campaign = { ...newCampaign(), stage: 'camp' }, next = campaignReducer(c, { type: 'FUNDRAISE' });
    expect(next.activities).toBe(2); expect(next.supply).toBe(4); expect(next.gold).toBe(130); expect(campaignReducer(next, { type: 'FUNDRAISE' })).toBe(next);
  });
  it('returns the chosen relationship and training to the final dialogue', () => {
    const first = endingLines(2, true, { 'harry-zhao': 0, 'hermione-liang': 0 }, ['zhao']).map(l => l.text).join('');
    const second = endingLines(2, true, { 'harry-zhao': 1, 'hermione-liang': 1 }, []).map(l => l.text).join('');
    expect(first).toContain('先发信号'); expect(second).toContain('留下接应'); expect(first).toContain('回溯能追回一次失误'); expect(first).not.toBe(second);
  });
});
