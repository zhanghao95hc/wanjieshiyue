import { planNext } from './strategy';
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { campaignReducer as step, newCampaign } from '../src/game/campaign';
import {
  battleReducer,
  createBattle,
  supportFor,
  wagonAdvance,
  skillSummary,
  heroUnit,
} from '../src/game/battle';
import { partnership } from '../src/game/partnership';
import { companyChapter, RECRUITS, WAVES, worldOf, WORLDS, welcomeRecruits } from '../src/game/company';
import { HEROES, HERO_IDS } from '../src/game/data';
import { activeParty, chapterRoster } from '../src/game/expedition';
import { decodeSave, encodeSave } from '../src/game/storage';
import { projectCombat } from '../src/game/combat-projection';
import type { Campaign } from '../src/game/types';

function chapter(n: number): Campaign {
  if (n === 1) return welcomeRecruits({ ...newCampaign(), stage: 'camp' });
  if (n === 2)
    return step(
      {
        ...chapter(1),
        stage: 'complete',
        result: {
          mission: 'bridge',
          rescued: 1,
          device: false,
          cache: false,
          turns: 8,
          fallen: 0,
          attacks: 3,
          skills: 0,
          rewinds: 0,
          xp: 80,
        },
      },
      { type: 'OPEN_COUNCIL' },
    );
  const foundry = decodeSave(
    readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'),
  )!;
  if (n === 3) return foundry;
  if (n === 5)
    return decodeSave(readFileSync(new URL('../docs/归航灯塔_章节起点.json', import.meta.url), 'utf8'))!;
  return step(
    { ...foundry, stage: 'report', result: { ...foundry.result!, mission: 'foundry' } },
    { type: 'REPORT_NEXT' },
  );
}

describe('五章共同名册', () => {
  it('各世界补齐七名招募伙伴，旧档按当前章节追加入队', () => {
    expect(new Set(RECRUITS).size).toBe(42);
    for (let i = 1; i <= 5; i++) {
      const c = chapter(i),
        ids = chapterRoster(c);
      expect(ids).toHaveLength([12, 18, 32, 45, 51][i - 1]);
      expect(companyChapter(c)).toBe(i);
      for (const world of WORLDS)
        expect(ids.filter((id) => RECRUITS.some((r) => r === id) && worldOf(id) === world)).toHaveLength(
          [1, 2, 4, 6, 7][i - 1],
        );
      expect(welcomeRecruits(c)).toBe(c);
      expect(decodeSave(encodeSave(c))).toEqual(c);
    }
  });
  it('兼容六人旧档，并拒绝越章队员、队长替换和坏成长记录', () => {
    const old = { ...newCampaign(), stage: 'camp' as const };
    const c = decodeSave(encodeSave(old))!;
    expect(chapterRoster(c)).toHaveLength(12);
    expect(activeParty(c)).toEqual(HERO_IDS);
    expect(step(c, { type: 'FIELD_SWAP', slot: 0, hero: 'huang' })).toBe(c);
    expect(step(c, { type: 'FIELD_SWAP', slot: 1, hero: 'thor' })).toBe(c);
    expect(
      decodeSave(encodeSave({ ...c, lineup: ['lan', 'thor', 'zhao', 'brun', 'harry', 'nezha'] })),
    ).toBeNull();
    expect(
      decodeSave(encodeSave({ ...c, roster: { ...c.roster, huang: { ...c.roster.huang, level: 0 } } })),
    ).toBeNull();
    const taught = step(c, { type: 'TEACH', hero: 'huang' });
    expect(taught.roster.huang.attack).toBe(1);
    expect(
      decodeSave(encodeSave(step(taught, { type: 'CERTIFY', hero: 'huang', career: 'ranger' })))?.roster.huang
        .career,
    ).toBe('ranger');
  });
  for (const [wave, ids] of WAVES.entries())
    for (const hero of ids) {
      it(HEROES[hero].name + '在报到当章可编队、施放战技、读档并回溯', () => {
        let c = step(chapter(wave + 1), { type: 'FIELD_SWAP', slot: 1, hero });
        c = step(
          c,
          wave === 0
            ? { type: 'DEPART' }
            : wave === 1
              ? { type: 'CHOOSE_ROUTE', route: 'warrant' }
              : { type: 'MARCH' },
        );
        c = step(c, { type: 'START_MISSION' });
        let b = c.battle!;
        const u = b.units.find((x) => x.id === hero)!,
          sig = HEROES[hero].signature;
        expect(b.units.filter((x) => x.side === 'ally')).toHaveLength(6);
        expect(u.strength).toBeGreaterThan(0);
        const help = sig.kind === 'heal',
          target = b.units.find((x) => (help ? x.id === 'lan' : x.side === 'enemy'))!;
        Object.assign(u, { x: 4, y: 4, accuracy: 180, crit: 0, hp: u.maxHp - 8 });
        Object.assign(target, {
          x: 4 + Math.max(1, sig.range[0]),
          y: 4,
          hp: help ? 15 : 60,
          maxHp: help ? 36 : 60,
          luck: 30,
          armorBreak: 0,
        });
        const allyOrFoe = b.units.find((x) =>
          help ? x.side === 'ally' && x !== u && x !== target : x.side === 'enemy' && x !== target,
        )!;
        Object.assign(allyOrFoe, { x: target.x, y: 5, hp: 18, maxHp: 28, shield: 0 });
        if (help) Object.assign(target, { disarm: 1, burn: 1, root: 1, armorBreak: 1 });
        const preview = projectCombat(b, u, target, 'skill');
        const n = battleReducer(b, { type: 'COMBAT', id: hero, target: target.id, mode: 'skill' });
        expect(n).not.toBe(b);
        const result = n.units.find((x) => x.id === target.id)!,
          acted = n.units.find((x) => x.id === hero)!;
        expect(acted.skills).toBe(u.skills - 1);
        expect(acted.acted).toBe(true);
        if (sig.tactic === 'splash' || sig.tactic === 'pulse')
          expect(n.units.find((x) => x.id === allyOrFoe.id)!.hp).toBe(sig.tactic === 'splash' ? 14 : 23);
        for (const change of preview.area) {
          expect(n.units.find((u) => u.id === change.unit.id)).toMatchObject({
            hp: change.hp,
            shield: change.shield,
          });
        }
        if (sig.tactic === 'splash' || sig.tactic === 'pulse') {
          expect(preview.area.some((change) => change.unit === allyOrFoe)).toBe(true);
        }
        if (sig.tactic === 'cleanse')
          expect([result.disarm, result.root, result.armorBreak, result.burn]).toEqual([0, 0, 0, 0]);
        if (sig.tactic === 'siphon') {
          // A counterattack can take more HP than the strike just returned.
          const hpLog = n.logs.find((l) => l.visual?.kind === 'heal' && l.visual.target === hero);
          const gain = Math.min(8, target.hp - result.hp, u.maxHp - u.hp);
          expect(hpLog?.amount).toBe(gain);
          expect(hpLog?.visual?.hp).toBe(u.hp + gain);
          const counters = n.logs.filter(
            (l) => l.id > hpLog!.id && l.visual?.kind === 'strike' && l.visual.target === hero,
          );
          expect(acted.hp).toBe(counters.at(-1)?.visual?.hp ?? u.hp + gain);
        }
        if (sig.tactic === 'brace')
          expect(n.logs.some((l) => l.visual?.target === hero && l.visual.shield === 6)).toBe(true);
        if (help) expect(result.hp).toBe(preview.targetHp);
        expect(
          decodeSave(encodeSave({ ...c, battle: n }))?.battle?.units.find((x) => x.id === hero)?.skills,
        ).toBe(acted.skills);
        b = battleReducer(n, { type: 'REWIND', index: 0 });
        expect(b.units.find((x) => x.id === hero)?.skills).toBe(u.skills);
      });
    }
  it('标准难度带着新伙伴从断桥走到两岸来信', () => {
    let c = chapter(1);
    const play = () => {
      c = step(c, { type: 'START_MISSION' });
      let b = c.battle!;
      for (let turn = 0; turn < 450 && b.status === 'playing'; turn++) {
        const action = planNext(b)!;
        const next = battleReducer(b, action);
        expect(next).not.toBe(b);
        b = next;
      }
      expect(b.status, b.mission + ' · ' + b.reason).toBe('won');
      c = step(step({ ...c, battle: b }, { type: 'REPORT_NEXT' }), { type: 'REPORT_NEXT' });
    };
    c = step(step(c, { type: 'FIELD_SWAP', slot: 1, hero: 'huang' }), { type: 'DEPART' });
    play();
    c = step(c, { type: 'FINISH' });
    c = step(step(c, { type: 'FIELD_SWAP', slot: 2, hero: 'guanyu' }), {
      type: 'CHOOSE_ROUTE',
      route: 'testimony',
    });
    play();
    c = step(step(c, { type: 'FINISH' }), { type: 'OPEN_EXPEDITION' });
    expect(activeParty(c)).toEqual(['lan', 'huang', 'guanyu', 'natasha', 'nezha', 'brun']);
    c = step(step(c, { type: 'FIELD_SWAP', slot: 4, hero: 'luna' }), { type: 'MARCH' });
    play();
    expect(activeParty(c)).toContain('luna');
    c = step(step(c, { type: 'FIELD_SWAP', slot: 5, hero: 'thor' }), { type: 'MARCH' });
    play();
    expect(step(c, { type: 'FINISH' }).stage).toBe('complete');
  });
  it('更换阵容后胜利经验只归本场上阵者', () => {
    const c = step(chapter(1), { type: 'FIELD_SWAP', slot: 1, hero: 'huang' });
    const b = createBattle(c, 'bridge');
    b.status = 'won';
    const report = step({ ...c, battle: b, stage: 'battle' }, { type: 'REPORT_NEXT' });
    expect(report.result!.growth!.map((g) => g.hero)).toEqual(activeParty(c));
    expect(report.roster.harry).toEqual(c.roster.harry);
    expect(report.roster.huang.xp).toBeGreaterThan(0);
  });
});

describe('换阵与搭档成长', () => {
  function bridge() {
    const ready = step(chapter(1), { type: 'PAIR', pair: ['lan', 'harry'] });
    return step(step(ready, { type: 'DEPART' }), { type: 'START_MISSION' });
  }
  it('轮换队员可互换站位，队长与空位不受影响', () => {
    const c = chapter(1);
    const next = step(c, { type: 'FIELD_SWAP', slot: 1, hero: 'zhao' });
    expect(activeParty(next).slice(0, 3)).toEqual(['lan', 'zhao', 'harry']);
    expect(step(next, { type: 'FIELD_SWAP', slot: 2, hero: 'lan' })).toBe(next);
    expect(step(next, { type: 'PAIR', pair: ['harry', 'harry'] })).toBe(next);
    expect(step(next, { type: 'PAIR', pair: ['harry', 'alu'] })).toBe(next);
  });
  it('候补合练每章一次，只提升落后者，保留成长与通货限制', () => {
    const c = { ...chapter(3), gold: 80 };
    const paid = step(c, { type: 'COACH', hero: 'alu' });
    expect(paid.gold).toBe(40);
    expect(paid.roster.alu).toEqual({ ...c.roster.alu, level: 3 });
    expect(step(paid, { type: 'COACH', hero: 'huang' })).toBe(paid);
    expect(step({ ...c, gold: 39 }, { type: 'COACH', hero: 'alu' }).gold).toBe(39);
    expect(step(c, { type: 'COACH', hero: 'lan' })).toBe(c);
    expect(decodeSave(encodeSave(paid))).toEqual(paid);
    expect(decodeSave(encodeSave({ ...paid, coachedChapters: [3, 3] }))).toBeNull();
  });
  it('协作仅在靠近时生效，回溯同步撤销，胜利只结算一次', () => {
    const c = bridge(),
      b = c.battle!,
      lan = b.units[0];
    expect(supportFor(b, lan).hit).toBe(5);
    const far = structuredClone(b);
    far.units[1].x += 4;
    far.units[0].hp--;
    expect(supportFor(far, far.units[0]).hit).toBe(0);
    expect(
      battleReducer(far, { type: 'COMBAT', id: 'lan', target: 'lan', mode: 'skill' }).partners?.cooperated,
    ).toBe(false);
    b.units[1].hp--;
    const n = battleReducer(b, { type: 'COMBAT', id: 'lan', target: 'harry', mode: 'skill' });
    expect(n.partners?.cooperated).toBe(true);
    expect(battleReducer(n, { type: 'REWIND', index: 0 }).partners?.cooperated).toBe(false);
    expect(decodeSave(encodeSave({ ...c, battle: n }))?.battle).toEqual(n);
    const broken = structuredClone(n);
    broken.past[0].core.partners!.tier = 2;
    expect(decodeSave(encodeSave({ ...c, battle: broken }))).toBeNull();
    n.units.find((u) => u.side === 'neutral')!.escaped = true;
    const report = step({ ...c, battle: { ...n, status: 'won' } }, { type: 'REPORT_NEXT' });
    expect(report.sharedVictories).toEqual({ 'harry/lan': 1 });
    expect(decodeSave(encodeSave(report))).toEqual(report);
    expect(step(report, { type: 'REPORT_NEXT' }).sharedVictories).toEqual(report.sharedVictories);
    expect(decodeSave(encodeSave({ ...report, sharedVictories: { 'lan/harry': 1 } }))).toBeNull();
  });
  it('战败后更换伙伴保留路线与投入，重建回合且清除临时协作', () => {
    const c = bridge(),
      b = c.battle!;
    const party = activeParty(c).slice();
    party[1] = 'alu';
    expect(step(c, { type: 'REGROUP', party })).toBe(c);
    const lost: Campaign = { ...c, battle: { ...b, status: 'lost', turn: 8 } };
    const next = step(lost, { type: 'REGROUP', pair: ['alu', 'lan'], party });
    expect(next.battle).toMatchObject({
      status: 'playing',
      turn: 1,
      mission: 'bridge',
      partners: { pair: ['alu', 'lan'], cooperated: false },
    });
    expect(next.gold).toBe(lost.gold);
    expect(next.roster).toEqual(lost.roster);
    expect(next.battle!.units[1].hero).toBe('alu');
    expect(decodeSave(encodeSave(next))).toEqual(next);
    const foundry = step(step(chapter(3), { type: 'MARCH' }), { type: 'START_MISSION' });
    const retry = step(
      { ...foundry, battle: { ...foundry.battle!, status: 'lost' } },
      { type: 'REGROUP', party },
    );
    expect(retry.expedition).toEqual({ ...foundry.expedition, party });
    expect(retry.battle!.mission).toBe('foundry');
    expect(decodeSave(encodeSave(retry))).toEqual(retry);
  });
  it('三场胜利达到最高阶，伙伴退场或离队不提供支援，重新出战保留战历', () => {
    const c = step(
      { ...chapter(4), sharedVictories: { 'lan/zhao': 3 } },
      { type: 'PAIR', pair: ['zhao', 'lan'] },
    );
    const b = createBattle(c, 'kiln');
    expect(partnership(c, ['lan', 'zhao'])).toMatchObject({ tier: 3, hit: 8, defense: 2 });
    expect(supportFor(b, b.units[0])).toMatchObject({ hit: 8, defense: 2 });
    b.units.find((u) => u.id === 'zhao')!.hp = 0;
    expect(supportFor(b, b.units[0])).toMatchObject({ hit: 0, defense: 0 });
    const reserve = step(c, { type: 'FIELD_SWAP', slot: 1, hero: 'tyr' });
    expect(createBattle(reserve, 'kiln').partners).toBeUndefined();
    const back = step(reserve, { type: 'FIELD_SWAP', slot: 1, hero: 'zhao' });
    expect(createBattle(back, 'kiln').partners?.tier).toBe(3);
    expect(decodeSave(encodeSave(back))?.sharedVictories).toEqual(c.sharedVictories);
  });
  it('战技说明保留特殊护盾，读出研修后的治疗量与威力', () => {
    const c = chapter(3);
    const brun = heroUnit('brun', 0, 0, c);
    expect(skillSummary({ ...brun, training: 'guard' })).toContain('恢复生命+12 · 护盾+8');
    const id = RECRUITS.find((i) => HEROES[i].signature.tactic === 'brace')!;
    expect(skillSummary(heroUnit(id, 0, 0, c))).toContain('6点护盾');
    expect(skillSummary({ ...heroUnit('zhao', 0, 0, c), training: 'attack' })).toContain('威力+8');
  });
  it('范围伤害按每个敌人的护盾结算，主目标退出仍会触发', () => {
    const c = step(chapter(1), { type: 'FIELD_SWAP', slot: 1, hero: 'neville' });
    const b = createBattle(c, 'bridge');
    const [enemy, other, guard] = b.units.filter((u) => u.side === 'enemy');
    const actor = b.units[1];
    Object.assign(actor, { x: 5, y: 4, accuracy: 200 });
    Object.assign(enemy, { x: 8, y: 4, hp: 1, res: 0 });
    Object.assign(other, { x: 9, y: 4, shield: 2 });
    Object.assign(guard, { x: 8, y: 5, shield: 5 });
    const preview = projectCombat(b, actor, enemy, 'skill');
    const actual = battleReducer(b, { type: 'COMBAT', id: actor.id, target: enemy.id, mode: 'skill' });
    expect(actual.units.find((u) => u.id === enemy.id)!.hp).toBe(0);
    expect(preview.area).toHaveLength(2);
    expect(preview.area.map(({ hp, shield }) => [hp, shield])).toEqual([
      [other.hp - 2, 0],
      [guard.hp, 1],
    ]);
    for (const { unit, hp, shield } of preview.area)
      expect(actual.units.find((u) => u.id === unit.id)).toMatchObject({ hp, shield });
  });
  it('无效援护不消耗行动也不计协作，满血时仍可加盾、净化或治疗相邻队友', () => {
    const b = bridge().battle!;
    const action = { type: 'COMBAT', id: 'lan', target: 'harry', mode: 'skill' } as const;
    expect(battleReducer(b, action)).toBe(b);
    expect(b.partners?.cooperated).toBe(false);
    const targeted = { ...action, id: 'brun', target: 'lan' };
    const shielded = battleReducer(b, targeted);
    expect(shielded.units[0].shield).toBe(4);
    b.units[0].shield = 4;
    expect(battleReducer(b, targeted)).toBe(b);
    const c = step(chapter(3), { type: 'FIELD_SWAP', slot: 1, hero: 'lingcao' });
    const battle = createBattle(c, 'foundry');
    const pulse = { ...targeted, id: 'lingcao' };
    expect(battleReducer(battle, pulse)).toBe(battle);
    Object.assign(battle.units[3], { x: 3, y: 4, hp: 20 });
    expect(battleReducer(battle, pulse).units[3].hp).toBe(25);
    const clean = step(chapter(3), { type: 'FIELD_SWAP', slot: 1, hero: 'luna' });
    const next = createBattle(clean, 'foundry');
    next.units[0].burn = 1;
    expect(battleReducer(next, { ...targeted, id: 'luna' }).units[0].burn).toBe(0);
  });
  it('缴械、落空和必定击退分别显示反击风险', () => {
    const b = bridge().battle!,
      actor = b.units[1],
      enemy = b.units.find((u) => u.side === 'enemy')!;
    Object.assign(actor, { accuracy: 160, x: 4, y: 4 });
    Object.assign(enemy, { range: [1, 1], x: 5, y: 4, hp: 55, magic: false, accuracy: 130 });
    expect(projectCombat(b, actor, enemy, 'skill').possibleCounter).toBeNull();
    actor.accuracy = 42;
    expect(projectCombat(b, actor, enemy, 'skill').conditionalCounter).toBe(true);
    actor.accuracy = 160;
    enemy.magic = true;
    expect(projectCombat(b, actor, enemy, 'skill').possibleCounter).toBeTruthy();
    enemy.hp = 1;
    expect(projectCombat(b, actor, enemy, 'attack').possibleCounter).toBeNull();
  });
  it('车队终点被占时不消耗行动，能越过友军停在空格', () => {
    const b = bridge().battle!,
      wagon = b.units.find((u) => u.side === 'neutral')!;
    const actors = b.units.filter((u) => u.side === 'ally');
    for (let i = 0; i < 3; i++) Object.assign(actors[i], { x: wagon.x + i + 1, y: wagon.y });
    const action = { type: 'INTERACT', what: 'escort', id: actors[0].id, target: wagon.id } as const;
    expect(wagonAdvance(b, wagon, 3)).toBe(0);
    expect(battleReducer(b, action)).toBe(b);
    actors[2].y++;
    expect(wagonAdvance(b, wagon, 3)).toBe(3);
    expect(battleReducer(b, action).units.find((u) => u.id === wagon.id)!.x).toBe(wagon.x + 3);
  });
});
