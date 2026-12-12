import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { campaignReducer as step } from '../src/game/campaign';
import { WAVES } from '../src/game/company';
import { decodeSave, encodeSave } from '../src/game/storage';
import { expeditionLines, fieldMarker, fieldNodes } from '../src/game/expedition';
import { planNext } from './strategy';
import type { Campaign } from '../src/game/types';

const raw = readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8');
const camp = decodeSave(raw)!;
const intro = step(camp, { type: 'MARCH' });
const start = step(intro, { type: 'START_MISSION' });
const roundtrip = (c: Campaign) => decodeSave(encodeSave(c));
function finalReport() {
  let c = start;
  for (let i = 0; i < 250 && c.battle!.status === 'playing'; i++) {
    c = step(c, { type: 'BATTLE', action: planNext(c.battle!)! });
  }
  expect(c.battle!.status).toBe('won');
  return step(c, { type: 'REPORT_NEXT' });
}
describe('归航档案的一致性', () => {
  it('保留旧营地来源和个人记录，只能从第四章结局启程一次', () => {
    const prev = {
      ...structuredClone(camp),
      stage: 'complete' as const,
      expedition: { ...camp.expedition!, mission: 'kiln' as const },
    };
    for (const id of WAVES[4]) Reflect.deleteProperty(prev.roster, id);
    const next = step(roundtrip(prev)!, { type: 'OPEN_BEACON' });
    expect(next.stage).toBe('expeditionCamp');
    expect(next.roster).toMatchObject(prev.roster);
    expect(WAVES[4].every((id) => next.roster[id])).toBe(true);
    expect(next.expedition).toEqual(camp.expedition);
    expect(next.supportChoices).toEqual(camp.supportChoices);
    expect(next.battle).toBeNull();
    expect(step(next, { type: 'OPEN_BEACON' })).toBe(next);
    expect(step(next, { type: 'HEAT_PRIORITY', priority: 'pump' })).toBe(next);
    expect(roundtrip({ ...next, stage: 'embersEnd' })).toBeNull();
    expect(roundtrip({ ...prev, stage: 'beaconIntro' })).toBeNull();
  });
  it('任务简报随行动令和热源改变，队伍可在章内继续成长', () => {
    const scene = (c: Campaign) =>
      expeditionLines(c)
        .map((l) => l.text)
        .join('/');
    expect(scene(intro)).toContain('听证');
    expect(scene({ ...intro, route: 'warrant' })).toContain('密令');
    expect(scene({ ...intro, expedition: { ...intro.expedition!, priority: 'pump' } })).toContain('北泵已把洪峰分走大半');
    const taught = step(camp, { type: 'FIELD_LESSON', hero: 'shuodeng', focus: 'guard' });
    const trained = step(taught, { type: 'FIELD_DRILL', choice: 'signal' });
    expect(roundtrip(trained)?.expedition).toMatchObject({
      lesson: 'shuodeng',
      drills: { beacon: 'signal' },
    });
    expect(step(trained, { type: 'FIELD_DRILL', choice: 'shelter' })).toBe(trained);
  });
  it('绞盘时限和灯塔状态明确，两个视角共用同一标签', () => {
    const b = structuredClone(start.battle!);
    const label = (id: string) => fieldMarker(b, fieldNodes(b).find((n) => n.id === id)!);
    expect(label('signal')).toContain('待双灯');
    b.field!.opened.push('north', 'south');
    expect(label('signal')).toContain('缺人');
    b.field!.held = 1;
    expect(label('signal')).toContain('可发信号');
    b.turn = 5;
    expect(label('rescue')).toContain('最后');
    b.turn = 6;
    expect(label('rescue')).toContain('过期');
  });
  it.each([
    ['north,north', false],
    ['rescue', false],
    ['north', true],
    ['signal', false],
    ['north,south,signal', false],
    ['device', false],
  ] as const)('拒绝错误节点序列 %s 和救援标记 %s', (sequence, cache) => {
    const broken = structuredClone(start);
    broken.battle!.field!.opened = sequence.split(',');
    broken.battle!.cache = cache;
    expect(roundtrip(broken)).toBeNull();
  });
  it('拒绝被篡改的首灯、回溯历史或虚报的救援结果', () => {
    const report = finalReport();
    const first = report.battle!.field!.opened.find((n) => n === 'north' || n === 'south');
    expect(roundtrip(report)?.result?.firstLight).toBe(first);
    const broken = structuredClone(report);
    broken.battle!.past[0].core.field!.opened = ['signal'];
    expect(roundtrip(broken)).toBeNull();
    expect(roundtrip({ ...report, result: { ...report.result!, firstLight: first === 'north' ? 'south' : 'north' } })).toBeNull();
    expect(roundtrip({ ...report, result: { ...report.result!, cache: false } })).toBeNull();
    const ending = step(report, { type: 'REPORT_NEXT' });
    const final = step(ending, { type: 'FINISH' });
    expect(roundtrip(final)?.stage).toBe('complete');
    expect(step(final, { type: 'OPEN_BEACON' })).toBe(final);
    expect(step(final, { type: 'REPORT_NEXT' })).toBe(final);
  });
});
