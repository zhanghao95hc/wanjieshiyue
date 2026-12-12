import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { battleReducer, forecast, movement, supportFor, targetLegal } from '../src/game/battle';
import { campaignReducer as step } from '../src/game/campaign';
import { chapterRoster, expeditionLines, fieldNodes, operable } from '../src/game/expedition';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { Battle, Campaign, HeatPriority } from '../src/game/types';
import { planNext } from './strategy';

const raw = readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8');
const camp = () => decodeSave(raw)!;
const depart = (c: Campaign) => step(step(c, { type: 'MARCH' }), { type: 'START_MISSION' });
function win(c: Campaign) {
  let b = c.battle!;
  for (let i = 0; i < 400 && b.status === 'playing'; i++) {
    const next = battleReducer(b, planNext(b)!);
    expect(next).not.toBe(b);
    b = next;
  }
  expect(b.status, b.reason).toBe('won');
  const report = step({ ...c, battle: b }, { type: 'REPORT_NEXT' });
  expect(decodeSave(encodeSave(report))).toEqual(report);
  return step(report, { type: 'REPORT_NEXT' });
}
function nextRound(b: Battle) {
  let next = battleReducer(b, { type: 'END_TURN' });
  for (let i = 0; i < 32 && next.phase === 'enemy' && next.status === 'playing'; i++)
    next = battleReducer(next, { type: 'ENEMY_STEP' });
  return next;
}
describe('salt bay expedition', () => {
  for (const difficulty of ['story', 'standard'] as const)
    for (const priority of ['ward', 'pump'] as HeatPriority[]) {
      it('resolves both chapters on ' + difficulty + ' with ' + priority, () => {
        let c = { ...camp(), difficulty };
        expect(chapterRoster(c)).toHaveLength(32);
        c = step(c, { type: 'FIELD_DRILL', choice: 'signal' });
        c = step(c, { type: 'FIELD_LESSON', hero: 'hermione', focus: 'guard' });
        c = step(c, { type: 'CERTIFY', hero: 'hermione', career: 'warden' });
        c = win(depart(c));
        expect(chapterRoster(c)).toHaveLength(45);
        expect(c.expedition!.party).toContain('eve');
        expect(c.roster.hermione.career).toBe('warden');
        expect(c.expedition!.drills).toEqual({ foundry: 'signal' });
        c = step(c, { type: 'HEAT_PRIORITY', priority });
        c = step(c, { type: 'FIELD_DRILL', choice: 'shelter' });
        c = step(c, { type: 'ASSIGN_CORPS', corps: 'medics' });
        c = win(depart(c));
        expect(c.stage).toBe('embersEnd');
        expect(expeditionLines(c)[0].speaker).toBe(priority === 'ward' ? 'eve' : 'liang');
        expect(decodeSave(encodeSave(step(c, { type: 'FINISH' })))?.result?.mission).toBe('kiln');
      });
    }
  it('keeps the captain, requires six and rejects unearned or repeated training', () => {
    let c = camp();
    expect(step(c, { type: 'TOGGLE_PARTY', hero: 'eve' })).toBe(c);
    expect(step(c, { type: 'TOGGLE_PARTY', hero: 'lan' })).toBe(c);
    c = step(c, { type: 'TOGGLE_PARTY', hero: 'brun' });
    expect(step(c, { type: 'MARCH' })).toBe(c);
    expect(decodeSave(encodeSave(c))!.expedition!.party).toHaveLength(5);
    c = step(c, { type: 'TOGGLE_PARTY', hero: 'harry' });
    c = step(c, { type: 'FIELD_LESSON', hero: 'liang', focus: 'attack' });
    expect(step(c, { type: 'FIELD_LESSON', hero: 'hermione', focus: 'guard' })).toBe(c);
    c = step(c, { type: 'FIELD_DRILL', choice: 'signal' });
    expect(step(c, { type: 'FIELD_DRILL', choice: 'shelter' })).toBe(c);
    const b = depart(c).battle!;
    expect(b.units.filter((u) => u.side === 'ally').map((u) => u.id)).toEqual(c.expedition!.party);
    expect(b.units.some((u) => u.id === 'brun')).toBe(false);
    const h = b.units.find((u) => u.id === 'hermione')!,
      l = b.units.find((u) => u.id === 'liang')!;
    Object.assign(l, { x: h.x + 2, y: h.y });
    expect(supportFor(b, h).hit).toBe(8);
    l.x++;
    expect(supportFor(b, h).hit).toBe(0);
  });
  it('requires the gate key, gives Hermione remote access and reverses her action', () => {
    const b = depart(camp()).battle!,
      n = fieldNodes(b)[0],
      h = b.units.find((u) => u.id === 'hermione')!;
    Object.assign(h, { x: n.x - 2, y: n.y });
    expect(operable(b, h, n)).toBe(false);
    b.units.find((u) => u.id === 'keeper-north')!.hp = 0;
    expect(operable(b, { ...h, hero: 'lan' }, n)).toBe(false);
    const operated = battleReducer(b, { type: 'OPERATE', id: h.id, node: n.id });
    expect(operated.field!.opened).toEqual(['north']);
    expect(battleReducer(operated, { type: 'OPERATE', id: h.id, node: n.id })).toBe(operated);
    expect(battleReducer(operated, { type: 'REWIND', index: 0 }).field).toEqual(b.field);
  });
  it('applies group orders, consumes one shared charge and round trips its history', () => {
    for (const corps of ['engineers', 'medics'] as const) {
      const c = depart(step(camp(), { type: 'ASSIGN_CORPS', corps })),
        b = c.battle!;
      const leader = b.units[0],
        ally = b.units[1];
      leader.hp -= 8;
      ally.hp -= 13;
      const result = battleReducer(b, { type: 'RALLY', id: leader.id });
      const affected = result.units.find((u) => u.id === ally.id)!;
      expect(corps === 'medics' ? affected.hp - ally.hp : affected.shield).toBe(corps === 'medics' ? 10 : 6);
      expect(result.field!.charges).toBe(1);
      expect(result.units[0].acted).toBe(true);
      const saved = decodeSave(encodeSave({ ...c, battle: result }))!;
      expect(battleReducer(saved.battle!, { type: 'REWIND', index: 0 }).field!.charges).toBe(2);
    }
  });
  it('restarts ward pressure after an unattended round, including at the deadline', () => {
    const c = win(depart(camp())),
      b = depart(c).battle!,
      n = fieldNodes(b)[0];
    for (const u of b.units.filter((u) => u.side === 'enemy')) u.hp = 0;
    const leader = b.units[0];
    Object.assign(leader, { x: n.x - 1, y: n.y });
    const opened = battleReducer(b, { type: 'OPERATE', id: leader.id, node: n.id });
    const first = nextRound(opened);
    expect(first.field!.held).toBe(1);
    const vacant = battleReducer(first, { type: 'MOVE', id: leader.id, x: n.x - 2, y: n.y });
    const cold = nextRound(vacant);
    expect(cold.field!.held).toBe(0);
    cold.turn = 10;
    expect(nextRound(cold).status).toBe('lost');
    expect(depart(c).battle!.field!.opened).toEqual([]);
  });
  it('gives the new field medic a distinct heal and Liang a ranged control skill', () => {
    const c = win(depart(camp())),
      b = depart(c).battle!,
      eve = b.units.find((u) => u.id === 'eve')!,
      l = b.units.find((u) => u.id === 'liang')!;
    const friend = b.units[0];
    friend.hp -= 20;
    Object.assign(eve, { x: friend.x, y: friend.y + 3 });
    expect(targetLegal(b, eve, friend, 'skill')).toBe(true);
    expect(forecast(b, eve, friend, 'skill').damage).toBe(18);
    const foe = b.units.find((u) => u.side === 'enemy')!;
    Object.assign(l, { x: foe.x - 4, y: foe.y });
    expect(targetLegal(b, l, foe, 'skill')).toBe(true);
    expect(forecast(b, l, foe, 'skill').effect).toContain('定身');
  });
  it('rejects corrupt deployments, mismatched field history and impossible drill entries', () => {
    const c = depart(camp()),
      b = c.battle!;
    const candidate = [...movement(b, b.units[0]).keys()][1].split(',').map(Number);
    const moved = battleReducer(b, { type: 'MOVE', id: 'lan', x: candidate[0], y: candidate[1] });
    moved.past[0].core.field!.priority = 'pump';
    expect(decodeSave(encodeSave({ ...c, battle: moved }))).toBeNull();
    c.expedition!.party[1] = 'nezha';
    expect(decodeSave(encodeSave(c))).toBeNull();
    const draft = camp();
    draft.expedition!.drills = { kiln: 'signal' };
    expect(decodeSave(encodeSave(draft))).toBeNull();
  });
});
