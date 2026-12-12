import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { supportFor } from '../src/game/battle';
import { campaignReducer as step } from '../src/game/campaign';
import { cartDelivered, expeditionLines, firstLight } from '../src/game/expedition';
import { decodeSave, encodeSave } from '../src/game/storage';
import { continuation } from '../src/game/support-echo';
import { supportStories } from '../src/game/support-stories';
import type { Campaign } from '../src/game/types';
import { planNext } from './strategy';

const original = decodeSave(
  readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'),
)!;
const harbor = decodeSave(readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8'))!;
const deploy = (camp: Campaign) => step(step(camp, { type: 'MARCH' }), { type: 'START_MISSION' });

function play(c: Campaign, reload = false) {
  for (let i = 0; i < 400 && c.battle?.status === 'playing'; i++) {
    const action = planNext(c.battle)!;
    const next = step(c, { type: 'BATTLE', action });
    expect(next, action.type).not.toBe(c);
    c = next;
    if (reload) {
      const loaded = decodeSave(encodeSave(next));
      expect(loaded, 'reload after ' + action.type).not.toBeNull();
      c = loaded!;
    }
  }
  expect(c.battle?.status, c.battle?.reason).toBe('won');
  const b = c.battle!;
  if (c.difficulty === 'standard') {
    expect(b.field?.staged).toBe(true);
    if (b.mission === 'kiln') {
      expect(cartDelivered(b)).toBe(true);
      expect(b.turn).toBeGreaterThanOrEqual(4);
    } else {
      expect(b.reinforcements).toBe(true);
      expect(b.turn).toBeGreaterThan(2);
      if (b.mission === 'foundry') expect(b.field?.opened.at(-1)).toBe('gauge');
      else expect(b.field?.held).toBe(1);
    }
  } else expect(b.field?.staged).toBeUndefined();
  return c;
}

function advance(c: Campaign) {
  const done = play(deploy(c));
  return step(step(done, { type: 'REPORT_NEXT' }), { type: 'REPORT_NEXT' });
}

describe('Sailing from the foundry to the lighthouse', () => {
  for (const difficulty of ['standard', 'story'] as const)
    for (const priority of ['ward', 'pump'] as const) {
      it('carries the campaign through three missions on ' + difficulty + ' / ' + priority, () => {
        const kiln = advance({ ...original, difficulty });
        const embers = advance(step(kiln, { type: 'HEAT_PRIORITY', priority }));
        expect(embers.stage).toBe('embersEnd');
        const oldEnd = decodeSave(encodeSave(step(embers, { type: 'FINISH' })))!;
        const port = step(oldEnd, { type: 'OPEN_BEACON' });
        expect(port.expedition).toMatchObject({ priority, mission: 'beacon' });
        const start = deploy(port);
        expect(start.battle?.field?.priority).toBe(priority);
        const done = play(start);
        const report = step(done, { type: 'REPORT_NEXT' });
        expect(report.result).toMatchObject({
          mission: 'beacon',
          cache: true,
          firstLight: firstLight(done.battle!),
        });
        expect(report.supply).toBe(port.supply + 2);
        const ending = step(report, { type: 'REPORT_NEXT' });
        expect(ending.stage).toBe('beaconEnd');
        expect(
          expeditionLines(ending).some((line) => line.text.includes(priority === 'ward' ? '病舍' : '北泵')),
        ).toBe(true);
        const complete = step(ending, { type: 'FINISH' });
        expect(decodeSave(encodeSave(complete))).toEqual(complete);
        expect(step(complete, { type: 'OPEN_BEACON' })).toBe(complete);
      });
    }

  it('loads the shared chapter start with its unanswered letter and survives a save after every action', () => {
    expect(harbor.stage).toBe('expeditionCamp');
    expect(harbor.expedition).toMatchObject({
      mission: 'beacon',
      party: ['lan', 'alu', 'eve', 'shuodeng', 'hermione', 'liang'],
    });
    const towline = supportStories.find((s) => s.id === 'towline')!;
    expect(continuation(harbor, towline)?.victories).toBeGreaterThan(0);
    expect(harbor.supportReplies?.towline).toBeUndefined();
    expect(harbor.supportChoices?.number).toBeUndefined();
    const done = play(deploy(harbor), true);
    expect(done.battle?.cache).toBe(true);
    expect(decodeSave(encodeSave(step(done, { type: 'REPORT_NEXT' })))?.stage).toBe('report');
  });

  it('allows a delayed crossing after reinforcements and the lost lifeboat, with no supply bonus', () => {
    let later = deploy(harbor);
    for (let i = 0; i < 80 && later.battle!.turn <= 5; i++) {
      const action =
        later.battle!.phase === 'player' ? { type: 'END_TURN' as const } : { type: 'ENEMY_STEP' as const };
      later = step(later, { type: 'BATTLE', action });
    }
    expect(later.battle).toMatchObject({ turn: 6, reinforcements: true, cache: false });
    expect(later.battle!.units.filter((u) => u.id.startsWith('beacon-east-'))).toHaveLength(2);
    const done = play(decodeSave(encodeSave(later))!);
    const report = step(done, { type: 'REPORT_NEXT' });
    expect(report.result).toMatchObject({ cache: false, mission: 'beacon' });
    expect(report.supply).toBe(harbor.supply);
    const end = step(report, { type: 'REPORT_NEXT' });
    expect(expeditionLines(end).some((line) => line.text.includes('没能赶上'))).toBe(true);
    expect(decodeSave(encodeSave(end))).toEqual(end);
  });

  it('also completes both lamps and the rescue without the remote operator', () => {
    const party = step(harbor, { type: 'FIELD_SWAP', slot: 4, hero: 'zhao' });
    expect(party.expedition!.party).not.toContain('hermione');
    const done = play(deploy(party));
    expect(done.battle?.cache).toBe(true);
  });

  it('applies both lantern drills only to the pair near one another', () => {
    for (const choice of ['signal', 'shelter'] as const) {
      const b = deploy(step(harbor, { type: 'FIELD_DRILL', choice })).battle!;
      const keeper = b.units.find((u) => u.id === 'shuodeng')!;
      const effect = supportFor(b, keeper);
      expect(effect).toEqual(choice === 'signal' ? { hit: 8, defense: 0 } : { hit: 0, defense: 2 });
      keeper.x += 1;
      expect(supportFor(b, keeper)).toEqual({ hit: 0, defense: 0 });
    }
  });
});
