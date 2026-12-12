import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { newCampaign, campaignReducer as step } from '../src/game/campaign';
import { companyChapter, welcomeRecruits } from '../src/game/company';
import { expeditionLines } from '../src/game/expedition';
import { decodeSave, encodeSave } from '../src/game/storage';
import { pairingKey, supportStories } from '../src/game/support-stories';
import { beaconEndingLines, beaconSupportLines, continuation, supportEnding } from '../src/game/support-echo';
import { CompanyPanel } from '../src/components/CompanyPanel';
import { TeamHistory } from '../src/components/CampaignStatus';
import type { Campaign } from '../src/game/types';

const first = () => welcomeRecruits({ ...newCampaign('story', '临川'), stage: 'camp' });
const vow = (c: Campaign, story: string, choice: 0 | 1 = 0) =>
  step(c, { type: 'SUPPORT_CHOICE', story, choice });
const reply = (c: Campaign, story: string, choice: 0 | 1 = 0) =>
  step(c, { type: 'SUPPORT_REPLY', story, choice });
const deploy = (c: Campaign, story: string) => step(c, { type: 'SUPPORT_DEPLOY', story });
const load = (c: Campaign) => decodeSave(encodeSave(c));

function depart(c: Campaign) {
  return c.stage === 'camp'
    ? step(c, { type: 'DEPART' })
    : c.stage === 'council'
      ? step(c, { type: 'CHOOSE_ROUTE', route: 'testimony' })
      : step(c, { type: 'MARCH' });
}

// Use the campaign's real promotion / roster / report transitions. The battle outcome
// is staged so each story can be checked for both victory branches in a short test.
function finish(c: Campaign, rescue = true) {
  const battle = c.battle!;
  const won = structuredClone(battle);
  won.status = 'won';
  if (won.mission === 'bridge') won.units.find((u) => u.side === 'neutral')!.escaped = true;
  if (won.mission === 'beacon') {
    won.field!.opened = ['south', 'north', ...(rescue ? ['rescue'] : []), 'signal'];
    won.cache = rescue;
    won.device = true;
  }
  const report = step({ ...c, battle: won }, { type: 'REPORT_NEXT' });
  const outro = step(report, { type: 'REPORT_NEXT' });
  const complete = step(outro, { type: 'FINISH' });
  if (complete.stage !== 'complete') return complete;
  return complete.result!.mission === 'kiln'
    ? step(complete, { type: 'OPEN_BEACON' })
    : complete.result!.mission === 'beacon'
      ? complete
      : step(complete, { type: 'OPEN_EXPEDITION' });
}

function advance(c: Campaign, target: number): Campaign {
  for (let n = companyChapter(c); n < target; n++) {
    c = finish(step(depart(c), { type: 'START_MISSION' }));
    expect(companyChapter(c)).toBe(n + 1);
  }
  return c;
}
const end = (c: Campaign, rescue = true) => finish(step(depart(c), { type: 'START_MISSION' }), rescue);

describe('支援续篇与归航', () => {
  it.each(supportStories)('《$title》的原答复、共同胜场、回信与供暖都影响后章', (story) => {
    const camp = advance(first(), story.chapter);
    const openings = new Set<string>(),
      endings = new Set<string>(),
      preludes = new Set<string>();
    for (const original of [0, 1] as const) {
      const atOrigin = vow(camp, story.id, original);
      expect(reply(atOrigin, story.id)).toBe(atOrigin);
      const next = advance(atOrigin, story.chapter + 1);
      expect(load(next)).toEqual(next);
      const scene = continuation(next, story)!;
      expect(scene.lines).toHaveLength(4);
      openings.add(scene.lines[0][1]);
      const veteran = { ...next, sharedVictories: { [pairingKey(story.pair)]: 1 } };
      expect(continuation(veteran, story)!.lines[2]).not.toEqual(scene.lines[2]);
      for (const response of [0, 1] as const) {
        const choice = reply(next, story.id, response);
        expect(choice.supportReplies?.[story.id]).toEqual({
          choice: response,
          chapter: story.chapter + 1,
          victories: 0,
        });
        expect(choice.entries).toHaveLength(next.entries.length + 1);
        expect(choice.gold).toBe(next.gold);
        expect(choice.supply).toBe(next.supply);
        expect(choice.activities).toBe(next.activities);
        expect(choice.supportChoices).toBe(next.supportChoices);
        expect(reply(choice, story.id, response === 0 ? 1 : 0)).toBe(choice);
        expect(load(choice)).toEqual(choice);
        const harbor = advance(choice, 5);
        const intro = depart(harbor);
        const lines = beaconSupportLines(intro);
        expect(lines).toHaveLength(2);
        expect(expeditionLines(intro)).toEqual(expect.arrayContaining(lines));
        if (story.id === 'towline') expect(lines[0].name).toBe('临川');
        preludes.add(lines[1].text);
        const complete = end(harbor);
        expect(complete.stage).toBe('complete');
        expect(load(complete)).toEqual(complete);
        const final = beaconEndingLines(complete);
        expect(expeditionLines({ ...complete, stage: 'beaconEnd' })).toEqual(expect.arrayContaining(final));
        expect(final[1].text).toContain(scene.answers[response].ending);
        endings.add(JSON.stringify(final));
        const switchHeat = (c: Campaign): Campaign => ({
          ...c,
          expedition: { ...c.expedition!, priority: 'pump' },
        });
        expect(beaconSupportLines(switchHeat(intro))[0]).not.toEqual(lines[0]);
        expect(beaconEndingLines(switchHeat(complete))[1]).not.toEqual(final[1]);
        const wonLater = { ...complete, sharedVictories: veteran.sharedVictories };
        expect(continuation(wonLater, story)!.lines).toEqual(scene.lines);
        expect(beaconEndingLines(wonLater)[0]).not.toEqual(final[0]);
        const twice = { ...complete, sharedVictories: { [pairingKey(story.pair)]: 2 } };
        expect(beaconEndingLines(twice)[0]).not.toEqual(beaconEndingLines(wonLater)[0]);
        expect(beaconEndingLines(twice)[0]).not.toEqual(final[0]);
      }
    }
    expect(openings.size).toBe(2);
    expect(preludes.size).toBe(2);
    expect(endings.size).toBe(4);
  });

  it('断桥真实援护与回溯改变第二章对话，回信后锁定当时的战历', () => {
    const story = supportStories[0];
    const start = step(depart(deploy(vow(first(), story.id, 1), story.id)), { type: 'START_MISSION' });
    start.battle!.units.find((u) => u.id === 'alu')!.hp--;
    const aided = step(start, {
      type: 'BATTLE',
      action: { type: 'COMBAT', id: 'lan', target: 'alu', mode: 'skill' },
    });
    expect(aided.battle?.partners?.cooperated).toBe(true);
    const rewind = step(aided, { type: 'BATTLE', action: { type: 'REWIND', index: 0 } });
    const veterans = finish(aided);
    const untested = finish(rewind);
    expect(continuation(veterans, story)!.lines[2]).not.toEqual(continuation(untested, story)!.lines[2]);
    const answered = reply(veterans, story.id);
    expect(continuation(load(answered)!, story)?.saved?.victories).toBe(1);
    const progress = continuation(untested, story)!.progressId;
    const partial = step(untested, { type: 'STORY_PROGRESS', id: progress, index: 2 });
    expect(load(partial)!.storyProgress?.[progress]).toBe(2);
    expect(continuation(veterans, story)?.progressId).not.toBe(progress);
  });

  it('旧档保留原约定，延迟阅读按实际选择章解锁，第五章可首次阅读且不自动代选', () => {
    const late = vow(advance(first(), 3), 'towline', 1);
    expect(late.supportChapters).toEqual({ towline: 3 });
    expect(reply(late, 'towline')).toBe(late);
    const old = load({ ...late, supportChapters: undefined })!;
    expect(old.supportChapters).toBeUndefined();
    expect(reply(old, 'towline').supportReplies?.towline?.choice).toBe(0);
    expect(reply(advance(late, 4), 'towline').supportReplies?.towline?.chapter).toBe(4);
    const last = advance(first(), 5);
    expect(beaconSupportLines(last)).toEqual([]);
    expect(beaconEndingLines(end(last))).toEqual([]);
    const signed = vow(last, 'number');
    const unsigned = end(signed);
    expect(unsigned.supportReplies).toBeUndefined();
    expect(beaconEndingLines(unsigned)).toHaveLength(2);
    const answered = reply(signed, 'number', 1);
    expect(continuation(answered, supportStories[5])?.saved?.chapter).toBe(5);
    expect(load(answered)).toEqual(answered);
    expect(beaconEndingLines(end(answered))).not.toEqual(beaconEndingLines(unsigned));
    expect(reply(unsigned, 'number')).toBe(unsigned);
  });

  it('第五章补读不会重写战术，战报仅计入一次实际协作，归航结局使用新增胜场', () => {
    const story = supportStories[0];
    const ready = deploy(reply(vow(advance(first(), 5), story.id, 1), story.id, 0), story.id);
    const started = step(depart(ready), { type: 'START_MISSION' });
    expect(started.battle!.partners).toMatchObject({ vow: 1, cooperated: false });
    started.battle!.units.find((u) => u.id === 'alu')!.hp--;
    const aided = step(started, {
      type: 'BATTLE',
      action: { type: 'COMBAT', id: 'lan', target: 'alu', mode: 'skill' },
    });
    expect(aided.battle!.partners?.cooperated).toBe(true);
    const complete = finish(aided);
    const untested = finish(started);
    expect(complete.sharedVictories?.[pairingKey(story.pair)]).toBe(1);
    expect(beaconEndingLines(complete)[0]).not.toEqual(beaconEndingLines(untested)[0]);
    expect(continuation(complete, story)?.saved?.victories).toBe(0);
    expect(step(complete, { type: 'REPORT_NEXT' })).toBe(complete);
    expect(load(complete)).toEqual(complete);
  });

  it('优先当前搭档，支援手记保留所有组合与各自结局，绞盘失救时不宣告全员归航', () => {
    const camp = advance(first(), 5);
    const ready = supportStories.reduce((c, s) => reply(vow(c, s.id), s.id), camp);
    const panel = renderToStaticMarkup(createElement(CompanyPanel, { state: ready, dispatch: () => {} }));
    expect(panel).toContain('支援短篇');
    expect(panel).not.toContain('没有符合条件的伙伴');
    const selected = deploy(ready, 'map');
    expect(beaconSupportLines(selected).map((line) => line.speaker)).toEqual(['liang', 'sun']);
    const complete = end(selected);
    const archive = renderToStaticMarkup(createElement(TeamHistory, { state: complete }));
    expect(archive.match(/class="vow-ending"/g)).toHaveLength(6);
    for (const story of supportStories) {
      expect(archive).toContain(continuation(complete, story)!.title);
      expect(archive).toContain(supportEnding(complete, story)[1].text);
    }
    const missing = end(deploy(ready, 'towline'), false);
    const lines = beaconEndingLines(missing);
    expect(lines[0].text).toContain('第七个');
    expect(lines[1].text).toContain('等你娘回来');
    expect(load(missing)).toEqual(missing);
  });

  it('拒绝伪造、越权及重复回信', () => {
    const c = vow(advance(first(), 2), 'towline', 0);
    expect(reply(c, 'ghost')).toBe(c);
    expect(reply(c, 'towline', 2 as 0)).toBe(c);
    expect(reply(c, 'blanket')).toBe(c);
    const original = { ...c, supportChapters: undefined };
    const replyRecord = { chapter: 2, victories: 0, choice: 1 };
    for (const invalid of [
      { supportChapters: { ghost: 1 } },
      { supportChapters: { blanket: 1 } },
      { supportChapters: { towline: 3 } },
      { supportReplies: { blanket: replyRecord } },
      { supportReplies: { ghost: replyRecord } },
      { supportReplies: { towline: null } },
      { supportReplies: { towline: { ...replyRecord, choice: '1' } } },
      { supportReplies: { towline: { ...replyRecord, victories: 1 } } },
      { supportReplies: { towline: { ...replyRecord, chapter: 1 } } },
      { supportReplies: { towline: replyRecord }, supportChapters: { towline: 2 } },
    ])
      expect(load({ ...original, ...invalid } as Campaign)).toBeNull();
    const intro = depart(original);
    expect(reply(intro, 'towline')).toBe(intro);
    const answered = reply(original, 'towline');
    expect(reply(answered, 'towline', 1)).toBe(answered);
  });
});
