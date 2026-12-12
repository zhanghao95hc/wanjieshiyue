import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { campaignReducer } from '../src/game/campaign';
import { HARBOR_CREWS, harborRecruits } from '../src/game/harbor-crews';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { Campaign, CampaignAction } from '../src/game/types';
import { planNext } from './strategy';

const foundry = decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
const port = decodeSave(readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8'))!;

function step(c: Campaign, action: CampaignAction) {
  const next = campaignReducer(c, action);
  expect(next, c.stage + ' · ' + JSON.stringify(action)).not.toBe(c);
  return next;
}

function reload(c: Campaign) {
  const saved = decodeSave(encodeSave(c));
  expect(saved, '读档 · ' + c.stage + ' · ' + c.expedition?.mission).not.toBeNull();
  return saved!;
}

function play(camp: Campaign, chapter: 3 | 4 | 5, rest: number) {
  let c = structuredClone(camp);
  const crew = HARBOR_CREWS[chapter - 3].filter((_, slot) => slot !== rest);
  for (const [i, hero] of crew.entries()) {
    if (c.expedition!.party[i + 1] !== hero) c = step(c, { type: 'FIELD_SWAP', slot: i + 1, hero });
  }
  c = reload(step(step(c, { type: 'MARCH' }), { type: 'START_MISSION' }));
  expect(c.difficulty).toBe('standard');
  expect(c.battle!.units.filter((u) => u.side === 'ally').map((u) => u.id)).toEqual(['lan', ...crew]);

  // Keep the policy blind to the seed. The action cap only guards against a stalled turn.
  for (let i = 0; i < 400 && c.battle!.status === 'playing'; i++) {
    const action = planNext(c.battle!)!;
    c = step(c, { type: 'BATTLE', action });
    if (action.type === 'OPERATE' || action.type === 'END_TURN') c = reload(c);
  }
  expect(c.battle!.status, c.battle!.reason || '战斗未能结算').toBe('won');
  c = reload(step(c, { type: 'REPORT_NEXT' }));
  if (chapter === 5) expect(c.result?.cache, '绞盘救援').toBe(true);
  c = reload(step(c, { type: 'REPORT_NEXT' }));
  if (chapter === 4) return reload(step(step(c, { type: 'FINISH' }), { type: 'OPEN_BEACON' }));
  if (chapter === 5) return reload(step(c, { type: 'FINISH' }));
  return c;
}

// Each branch can run by itself. A full run shares the completed chapters before each fork.
function checkpoint(run: () => Campaign) {
  let saved: Campaign | undefined;
  return () => (saved ??= run());
}

const rotations = HARBOR_CREWS[0].map((hero, rest) => ({
  rest,
  foundryReserve: harborRecruits[hero].name,
  kilnReserve: harborRecruits[HARBOR_CREWS[1][rest]].name,
  portReserve: harborRecruits[HARBOR_CREWS[2][rest]].name,
}));

describe.each(rotations)('标准难度 · 轮休 $foundryReserve / $kilnReserve / $portReserve', ({ rest }) => {
  const kiln = checkpoint(() => play(foundry, 3, rest));
  it('旧工坊档带五位新援完成双闸与交表', () => {
    expect(kiln().expedition?.mission).toBe('kiln');
  });
  for (const priority of ['ward', 'pump'] as const) {
    const route = priority === 'ward' ? '先暖病舍' : '先暖泵房';
    const beacon = checkpoint(() => play(step(kiln(), { type: 'HEAT_PRIORITY', priority }), 4, rest));
    it(route + ' · 护送暖炉车并进入第五章', () => {
      expect(beacon().expedition).toMatchObject({ mission: 'beacon', priority });
    });
    it(route + ' · 继承战役进度，救回小艇并完成引航', () => {
      expect(play(beacon(), 5, rest).stage).toBe('complete');
    });
  }
  it('旧灯塔档直接编入五位新援，救回小艇并完成引航', () => {
    expect(play(port, 5, rest).stage).toBe('complete');
  });
});
