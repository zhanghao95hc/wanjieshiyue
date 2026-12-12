import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UnitCommands } from '../src/components/UnitCommands';
import { CombatPreview } from '../src/components/CombatPreview';
import {
  actionUsable,
  battleReducer,
  effectiveAid,
  enemyPlan,
  forecast,
  key,
  rangeFor,
  targetLegal,
} from '../src/game/battle';
import { campaignReducer as step } from '../src/game/campaign';
import { CAREERS } from '../src/game/careers';
import { artUses, CAREER_ARTS } from '../src/game/career-arts';
import { projectCombat } from '../src/game/combat-projection';
import { buildPlayback, impactLabel } from '../src/game/playback';
import { displayedRanges } from '../src/game/ranges';
import { decodeSave, encodeSave } from '../src/game/storage';
import type { BattleCore, Career, Unit } from '../src/game/types';

const legacy = readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8');
const get = (battle: BattleCore, id: string) => battle.units.find((u) => u.id === id)!;
const command = (target: Unit) => ({ type: 'COMBAT', id: 'zhao', mode: 'art', target: target.id }) as const;
function setup(career: Career) {
  let c = decodeSave(legacy)!;
  const from = CAREERS[career].from;
  if (from) c = step(c, { type: 'CERTIFY', hero: 'zhao', career: from });
  c = step(c, { type: 'CERTIFY', hero: 'zhao', career });
  c = step(step(c, { type: 'MARCH' }), { type: 'START_MISSION' });
  const b = c.battle!;
  const actor = get(b, 'zhao'),
    friend = get(b, 'lan'),
    foe = b.units.find((u) => u.side === 'enemy')!;
  expect(actor.career).toBe(career);
  const art = CAREER_ARTS[career];
  return { c, b, actor, friend, foe, art };
}
function duel(career: Career) {
  const scene = setup(career);
  const { actor, foe, art } = scene;
  // Clear line, guaranteed hit, no crit, and a target that will survive.
  Object.assign(actor, { accuracy: 200, crit: 0, hp: actor.maxHp - 10 });
  Object.assign(foe, {
    x: actor.x + art.range[0],
    y: actor.y,
    hp: 80,
    maxHp: 80,
    luck: 40,
    shield: 2,
    magic: false,
    range: [1, 3],
    accuracy: 200,
    crit: 0,
    skill: 0,
  });
  return scene;
}

describe('八职专属战技', () => {
  it.each(['ranger', 'windrider', 'duelist', 'fencer', 'scholar', 'tactician'] as const)(
    '%s 命中、控制、反击和额外效果与预测逐项一致',
    (career) => {
      const { b, actor, foe, art } = duel(career);
      const splash = b.units.find((u) => u.side === 'enemy' && u !== foe)!;
      Object.assign(splash, { x: foe.x, y: foe.y + 1, shield: 1 });
      const order = command(foe);
      expect(targetLegal(b, actor, foe, 'art')).toBe(true);
      expect(rangeFor(actor, 'art')).toEqual(art.range);
      expect(displayedRanges(b, actor, 'art').attack.has(key(foe))).toBe(true);
      expect(targetLegal(b, actor, actor, 'art')).toBe(false);
      const p = projectCombat(b, actor, foe, 'art');
      expect(p.f).toMatchObject({ hit: 100, hits: 1, crit: 0, heal: false });
      expect(p.f.damage).toBe(forecast(b, actor, foe, 'attack').damage + art.bonus);
      expect(!!p.possibleCounter).toBe(art.effect !== 'disarm');
      const after = battleReducer(b, order);
      expect(get(after, actor.id)).toMatchObject({
        acted: true,
        artUses: 0,
        skills: actor.skills,
        durability: actor.durability - 3,
        xp: actor.xp + 8,
        hp: p.actorHp,
        shield: p.actorShield,
      });
      const hit = get(after, foe.id);
      expect(hit).toMatchObject({ hp: p.targetHp, shield: p.targetShield });
      expect(hit.disarm).toBe(Number(art.effect === 'disarm'));
      expect(hit.root).toBe(Number(art.effect === 'root'));
      expect(hit.armorBreak ?? 0).toBe(Number(art.effect === 'break'));
      if (hit.root) expect(key(enemyPlan(after, hit).destination)).toBe(key(hit));
      if (hit.disarm) expect(enemyPlan(after, hit).best).toBeNull();
      expect(get(after, splash.id).hp).toBe(splash.hp - (career === 'tactician' ? 3 : 0));
      if (career === 'tactician') expect(p.area.some((x) => x.unit === splash && x.amount === 3)).toBe(true);
      expect(after.skillCount).toBe(b.skillCount + 1);
      expect(after.past.at(-1)?.label).toContain(art.name);
      expect(after.logs.some((l) => l.text.includes(art.name))).toBe(true);
      const playback = buildPlayback(b, after, order);
      const strike = playback.find((x) => x.kind === 'strike')!;
      expect(strike.label).toContain(art.name);
      expect(strike.mode).toBe('art');
      expect(impactLabel(strike)).toBe(
        art.effect === 'break' ? '破甲' : art.effect === 'root' ? '定身' : '缴械',
      );
      if (art.effect !== 'break') expect(strike.effect).toBe(art.effect);
      expect(get(strike.after, actor.id).artUses).toBe(0);
    },
  );

  it.each(['warden', 'marshal'] as const)('%s 可保护满血目标，未造成任何变化时不消费行动', (career) => {
    const { b, actor, friend, foe, art } = setup(career);
    Object.assign(actor, { durability: 0, disarm: 1, skills: 0, shield: 0 });
    Object.assign(friend, { x: actor.x + 1, y: actor.y, hp: friend.maxHp - 8 });
    expect(targetLegal(b, actor, actor, 'art')).toBe(true);
    expect(targetLegal(b, actor, foe, 'art')).toBe(false);
    const p = projectCombat(b, actor, actor, 'art');
    expect(p.f).toMatchObject({ heal: true, damage: 0, counter: null });
    expect(p.targetShield).toBe(art.shield);
    const order = command(actor);
    const after = battleReducer(b, order);
    expect(get(after, actor.id)).toMatchObject({
      shield: art.shield,
      skills: 0,
      durability: 0,
      artUses: 0,
      xp: 8,
      acted: true,
    });
    expect(get(after, friend.id).hp).toBe(friend.hp + (career === 'marshal' ? 5 : 0));
    const clips = buildPlayback(b, after, order).filter((x) => x.kind === 'heal');
    expect(clips.every((x) => x.label.includes(art.name))).toBe(true);
    expect(clips[0].effect).toBe('shield');
    expect(impactLabel(clips[0])).toBe('护盾 ' + art.shield);
    actor.shield = 10;
    expect(effectiveAid(b, actor, actor, 'art')).toBe(career === 'marshal');
    friend.hp = friend.maxHp;
    expect(battleReducer(b, order)).toBe(b);
    actor.hp -= 9;
    expect(get(battleReducer(b, order), actor.id)).toMatchObject({ hp: actor.hp + art.bonus, shield: 10 });
  });

  it('军师擅长远战，不能贴身施展；术师不被缴械，落空也要消耗次数', () => {
    const { b, actor, foe, friend } = duel('tactician');
    expect(rangeFor(actor, 'art')).toEqual([2, 4]);
    expect(targetLegal(b, actor, { ...foe, x: actor.x + 1 }, 'art')).toBe(false);
    expect(targetLegal(b, actor, { ...foe, x: actor.x + 5 }, 'art')).toBe(false);
    expect(actionUsable(friend, 'art')).toBe(false);
    expect(actionUsable(foe, 'art')).toBe(false);
    expect(actionUsable({ ...actor, durability: 2 }, 'art')).toBe(false);
    expect(actionUsable({ ...actor, disarm: 1 }, 'art')).toBe(false);
    Object.assign(actor, { magic: true, skills: 0, durability: 1, disarm: 1 });
    foe.magic = true;
    expect(projectCombat(b, actor, foe, 'art').possibleCounter).not.toBeNull();
    const order = command(foe);
    const after = battleReducer(b, order);
    expect(get(after, actor.id)).toMatchObject({ durability: 0, skills: 0, artUses: 0 });
    expect(get(after, foe.id)).toMatchObject({ disarm: 0, durability: foe.durability - 1 });
    expect(impactLabel(buildPlayback(b, after, order).find((x) => x.kind === 'strike')!)).toBe('免疫缴械');
    Object.assign(actor, { accuracy: 0, skill: 0, luck: 0 });
    foe.magic = false;
    const miss = battleReducer(b, order);
    expect(get(miss, actor.id)).toMatchObject({ xp: 0, durability: 0, artUses: 0 });
    expect(get(miss, foe.id)).toMatchObject({ hp: foe.hp, disarm: 0, durability: foe.durability - 1 });
  });

  it('旧版职业战局补足一次，读档、回溯和再次施展都保留真实消耗', () => {
    const { c, b, actor, friend } = setup('marshal');
    delete actor.artUses;
    const loaded = decodeSave(encodeSave(c))!;
    expect(artUses(get(loaded.battle!, actor.id))).toBe(1);
    expect(targetLegal(b, actor, friend, 'art')).toBe(true);
    const order = command(friend);
    const after = battleReducer(loaded.battle!, order);
    const saved = decodeSave(encodeSave({ ...loaded, battle: after }))!.battle!;
    const used = get(saved, actor.id);
    expect(artUses(used)).toBe(0);
    expect(actionUsable(used, 'art')).toBe(false);
    expect(actionUsable(used, 'skill')).toBe(true);
    const restored = battleReducer(saved, { type: 'REWIND', index: saved.past.length - 1 });
    expect(artUses(get(restored, actor.id))).toBe(1);
    expect(get(restored, friend.id).shield).toBe(friend.shield);
    const replay = battleReducer(restored, order);
    expect(get(replay, actor.id)).toEqual(used);
    expect(get(replay, friend.id)).toEqual(get(saved, friend.id));
    for (const bad of [-1, 1, 2, 0.5, NaN, undefined]) {
      get(saved, actor.id).artUses = bad;
      expect(decodeSave(encodeSave({ ...loaded, battle: saved }))).toBeNull();
    }
    get(saved, actor.id).artUses = 0;
    get(saved.past.at(-1)!.core, actor.id).artUses = 3;
    expect(decodeSave(encodeSave({ ...loaded, battle: saved }))).toBeNull();
  });

  it('开局四格外的敌人可直接作为封阵目标，战技菜单和预测都展示准确的目标与消耗', () => {
    const { b, actor, foe } = setup('tactician');
    expect(targetLegal(b, actor, foe, 'art')).toBe(true);
    expect(displayedRanges(b, actor, 'art').attack.has(key(foe))).toBe(true);
    const menu = renderToStaticMarkup(
      createElement(UnitCommands, {
        unit: actor,
        battle: b,
        locked: false,
        choose: () => {},
        act: () => {},
      }),
    );
    expect(menu).toContain('art-command');
    expect(menu).toContain('封阵');
    expect(menu).toContain('2–4格');
    expect(menu).toContain('耐久−3');
    expect(menu).toContain('skill-command');
    const prompt = renderToStaticMarkup(
      createElement(CombatPreview, {
        unit: actor,
        battle: b,
        target: foe,
        mode: 'art',
        locked: false,
        act: () => {},
        back: () => {},
      }),
    );
    expect(prompt).toContain('职业技 1 → 0 次');
    expect(prompt).toContain('确认职业战技');
    expect(prompt).toContain('封阵');
  });

  it('角色原本擅长援护也可主动进攻，职业技不套用个人战技的威力、次数或射程', () => {
    const { b, friend, foe } = setup('ranger');
    Object.assign(friend, {
      career: 'duelist',
      training: 'guard',
      skills: 0,
      durability: 1,
      magic: true,
      accuracy: 55,
    });
    Object.assign(foe, { x: friend.x + 1, y: friend.y });
    expect(actionUsable(friend, 'skill')).toBe(false);
    expect(actionUsable(friend, 'art')).toBe(true);
    expect(targetLegal(b, friend, foe, 'art')).toBe(true);
    expect(targetLegal(b, friend, friend, 'art')).toBe(false);
    const f = forecast(b, friend, foe, 'art'),
      basic = forecast(b, friend, foe, 'attack');
    expect(f.heal).toBe(false);
    expect(f.hit).toBe(basic.hit + 10);
    expect(f.damage).toBe(basic.damage + 3);
    const next = battleReducer(b, { ...command(foe), id: friend.id });
    expect(get(next, friend.id)).toMatchObject({ durability: 0, skills: 0, artUses: 0 });
  });

  it('无职业的旧战斗保留原个人战技，按无效命令也不会产生回溯点', () => {
    const { b, actor, foe } = setup('ranger');
    delete actor.career;
    expect(artUses(actor)).toBe(0);
    expect(actionUsable(actor, 'art')).toBe(false);
    expect(actionUsable(actor, 'skill')).toBe(true);
    expect(displayedRanges(b, actor, 'art').attack.size).toBe(0);
    expect(battleReducer(b, command(foe))).toBe(b);
  });

  it('主目标被击退时获得20点经验，结算计一次战技，下一章可重新发动', () => {
    const { c, foe } = duel('duelist');
    foe.hp = 1;
    foe.shield = 0;
    const fought = step(c, { type: 'BATTLE', action: command(foe) });
    expect(get(fought.battle!, 'zhao')).toMatchObject({ xp: 20, artUses: 0 });
    expect(get(fought.battle!, foe.id).hp).toBe(0);
    fought.battle!.status = 'won';
    const report = step(fought, { type: 'REPORT_NEXT' });
    expect(report.result).toMatchObject({ skills: 1, attacks: 1, xp: 20 });
    expect(report.result!.growth.find((g) => g.hero === 'zhao')!.xp).toBe(70);
    const camp = step(report, { type: 'REPORT_NEXT' });
    const next = step(step(camp, { type: 'MARCH' }), { type: 'START_MISSION' });
    expect(artUses(get(next.battle!, 'zhao'))).toBe(1);
  });
});
