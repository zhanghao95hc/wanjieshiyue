import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { newCampaign, campaignReducer as step } from '../src/game/campaign';
import { battleReducer, createBattle, supportFor } from '../src/game/battle';
import { welcomeRecruits } from '../src/game/company';
import { activeParty } from '../src/game/expedition';
import { storyFormation } from '../src/game/partnership';
import { supportStories, storyAnswer, vowStatus } from '../src/game/support-stories';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { Campaign } from '../src/game/types';

function camp(n: number): Campaign {
  const c = welcomeRecruits({ ...newCampaign('standard', '临川'), stage: 'camp' });
  if (n === 1) return c;
  if (n === 2)
    return step(
      {
        ...c,
        stage: 'complete',
        result: {
          mission: 'bridge',
          rescued: 1,
          device: true,
          cache: true,
          turns: 9,
          fallen: 0,
          attacks: 3,
          skills: 2,
          rewinds: 0,
          xp: 80,
        },
      },
      { type: 'OPEN_COUNCIL' },
    );
  const ex = decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
  if (n === 3) return ex;
  return step(
    { ...ex, stage: 'report', result: { ...ex.result!, mission: 'foundry' } },
    { type: 'REPORT_NEXT' },
  );
}
function march(c: Campaign): Campaign {
  const intro =
    c.stage === 'camp'
      ? step(c, { type: 'DEPART' })
      : c.stage === 'council'
        ? step(c, { type: 'CHOOSE_ROUTE', route: 'testimony' })
        : step(c, { type: 'MARCH' });
  return step(intro, { type: 'START_MISSION' });
}
function deploy(c: Campaign, id: string, choice: 0 | 1 = 0) {
  return step(step(c, { type: 'SUPPORT_CHOICE', story: id, choice }), { type: 'SUPPORT_DEPLOY', story: id });
}

describe('搭档专属短篇', () => {
  it.each(supportStories)('《$title》报到当章可分别选择两条分支、编队、存档、进入战斗', (story) => {
    const c = camp(story.chapter);
    expect(c.supportChoices).toBeUndefined();
    expect(step(c, { type: 'SUPPORT_DEPLOY', story: story.id })).toBe(c);
    if (story.chapter > 1) {
      const locked = camp(story.chapter - 1);
      expect(step(locked, { type: 'SUPPORT_CHOICE', story: story.id, choice: 0 })).toBe(locked);
      expect(decodeSave(encodeSave({ ...locked, supportChoices: { [story.id]: 1 } }))).toBeNull();
    }
    expect(story.answers[0].echo).not.toBe(story.answers[1].echo);
    expect(story.answers[0].effect).not.toBe(story.answers[1].effect);
    for (const choice of [0, 1] as const) {
      const saved = step(c, { type: 'SUPPORT_CHOICE', story: story.id, choice });
      expect(saved.pair).toEqual(c.pair);
      expect(activeParty(saved)).toEqual(activeParty(c));
      expect(saved.supportChoices?.[story.id]).toBe(choice);
      expect(step(saved, { type: 'SUPPORT_CHOICE', story: story.id, choice: choice === 0 ? 1 : 0 })).toBe(
        saved,
      );
      const next = step(saved, { type: 'SUPPORT_DEPLOY', story: story.id });
      expect(activeParty(next)).toEqual(storyFormation(saved, story));
      expect(activeParty(next)[0]).toBe('lan');
      expect(new Set(activeParty(next)).size).toBe(6);
      expect(next.pair).toEqual(story.pair);
      expect(decodeSave(encodeSave(next))).toEqual(next);
      const playing = march(next);
      expect(playing.battle!.partners?.vow).toBe(choice);
      expect(decodeSave(encodeSave(playing))).toEqual(playing);
      expect(step(playing, { type: 'SUPPORT_DEPLOY', story: story.id })).toBe(playing);
      const b = playing.battle!,
        [a, z] = story.pair.map((id) => b.units.find((u) => u.hero === id)!);
      expect(Math.abs(a.x - z.x) + Math.abs(a.y - z.y)).toBeLessThanOrEqual(2);
      const answer = storyAnswer(story.pair, choice)!;
      // Reach an actual valid trigger for both plans, then break the link.
      if (answer.effect === 'together') Object.assign(z, { x: a.x + 1, y: a.y });
      if (answer.effect === 'apart' || answer.effect === 'aligned') Object.assign(z, { x: a.x + 2, y: a.y });
      if (answer.effect === 'diagonal') Object.assign(z, { x: a.x + 1, y: a.y + 1 });
      if (answer.effect === 'relief') b.turn = 4;
      if (answer.effect === 'escort')
        Object.assign(b.units.find((u) => u.side === 'neutral')!, { x: a.x, y: a.y + 1 });
      expect(vowStatus(b)?.ready).toBe(true);
      expect(supportFor(b, a)).toMatchObject({ hit: 5 + answer.hit, defense: answer.defense });
      expect(supportFor(b, z)).toMatchObject({ hit: 5 + answer.hit, defense: answer.defense });
      z.hp = 0;
      expect(supportFor(b, a)).toMatchObject({ hit: 0, defense: 0 });
    }
  });
  it('协作回溯、战报、读档与调换搭档均保留已选择的约定', () => {
    const c = deploy(camp(1), 'towline', 1);
    const reverse = step(c, { type: 'PAIR', pair: ['alu', 'lan'] });
    const start = march(reverse),
      b = start.battle!;
    expect(supportFor(b, b.units[0]).hit).toBe(15);
    b.units[1].hp--;
    const n = battleReducer(b, { type: 'COMBAT', id: 'lan', target: 'alu', mode: 'skill' });
    expect(n.partners?.cooperated).toBe(true);
    const restored = decodeSave(encodeSave({ ...start, battle: n }))!;
    expect(battleReducer(restored.battle!, { type: 'REWIND', index: 0 }).partners).toMatchObject({
      vow: 1,
      cooperated: false,
    });
    const broken = structuredClone(restored);
    broken.battle!.past[0].core.partners!.vow = 0;
    expect(decodeSave(encodeSave(broken))).toBeNull();
    n.units.find((u) => u.side === 'neutral')!.escaped = true;
    const report = step({ ...start, battle: { ...n, status: 'won' } }, { type: 'REPORT_NEXT' });
    expect(report.entries.join('')).toContain(storyAnswer(['lan', 'alu'], 1)!.echo);
    const council = step(step(report, { type: 'REPORT_NEXT' }), { type: 'FINISH' });
    const other = deploy(council, 'kite');
    expect(other.supportChoices).toEqual({ towline: 1, kite: 0 });
    const back = step(other, { type: 'SUPPORT_DEPLOY', story: 'towline' });
    expect(march(back).battle!.partners).toMatchObject({ vow: 1, tier: 1 });
  });
  it('拒绝不存在的短篇、伪造选择及不匹配战局，原有存档不自动获得加成', () => {
    const c = camp(1);
    expect(step(c, { type: 'SUPPORT_CHOICE', story: 'ghost', choice: 0 })).toBe(c);
    for (const supportChoices of [{ ghost: 0 }, { towline: -1 }, { towline: '1' }, { towline: null }]) {
      expect(decodeSave(encodeSave({ ...c, supportChoices } as unknown as Campaign))).toBeNull();
    }
    const old = march(
      step(step(c, { type: 'FIELD_SWAP', slot: 1, hero: 'alu' }), { type: 'PAIR', pair: ['lan', 'alu'] }),
    );
    expect(decodeSave(encodeSave(old))).toEqual(old);
    expect(supportFor(old.battle!, old.battle!.units[0]).hit).toBe(5);
    old.battle!.partners!.vow = 1;
    expect(decodeSave(encodeSave(old))).toBeNull();
  });
  it('未满员旧阵容不会留下空格或覆盖队长，未确认的战术不会生效', () => {
    const old: Campaign = { ...camp(1), lineup: ['lan'] };
    const result = deploy(old, 'blanket');
    expect(activeParty(result)).toEqual(['lan', 'zhao', 'eir']);
    expect(decodeSave(encodeSave(result))).toEqual(result);
    expect(step(result, { type: 'DEPART' })).toBe(result);
  });
});
