import { describe, expect, it } from 'vitest';
import { battleReducer, createBattle } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';
import { ALL_HERO_IDS, HEROES } from '../src/game/data';
import { abilityFor, CAREER_ARTS } from '../src/game/career-arts';
import { combatStyle, signatures } from '../src/game/combat-style';
import { actionLayout } from '../src/game/action-effects';
import { actionTiming, actorAdvance, actorLift, impactPause, releaseTime, zhaoThrust } from '../src/game/motion';
import { buildPlayback, effectFor, type PlaybackCue } from '../src/game/playback';
import { directExchange } from '../src/game/director';
import { groundRow, stageActor } from '../src/game/duel-stage';
import { paintAction } from '../src/scene/action-ink';
import type { Career, HeroId } from '../src/game/types';

function technique(id: HeroId, career?: Career): PlaybackCue {
  const before = createBattle(newCampaign(), 'training');
  const actor = before.units.find(u => u.id === 'zhao')!;
  Object.assign(actor, { id, hero: id, career, magic: HEROES[id].magic, range: HEROES[id].range });
  const mode = career ? 'art' : 'skill';
  const ability = abilityFor(actor, mode)!;
  const kind = ability.kind === 'heal' ? 'heal' : 'strike';
  const target = kind === 'heal' ? 'lan' : 'e1';
  const cue: PlaybackCue = { id: 'test', label: '', detail: '', before, after: before, kind, actor: id, target,
    mode, hit: true, effect: effectFor(actor, { kind, mode, effect: ability.effect }), duel:{ left:id, right:target },
    impact: .56, duration: 1000, progress: 0 };
  return { ...cue, ...actionTiming(cue) };
}

const from = { x: 320, y: 560, height: 300 }, to = { ...from, x: 870 };

// Exercise the procedural fallback without any DOM images, including vertical
// and mirrored trajectories. Invalid coordinates can otherwise disappear silently.
function pen() {
  const gradient = { addColorStop() {} };
  let depth = 0, paths = 0;
  const ctx = new Proxy({
    globalAlpha: 1, save(){ depth++; }, restore(){ depth--; },
    createRadialGradient: () => gradient, createLinearGradient: () => gradient,
  }, { get(obj, key) {
    if (key in obj) return Reflect.get(obj, key);
    return (...args: unknown[]) => {
      if (args.some(x => typeof x === 'number' && !Number.isFinite(x))) throw Error(String(key));
      if (key === 'fill' || key === 'stroke') paths++;
    };
  } });
  return { ctx: ctx as unknown as CanvasRenderingContext2D, depth: () => depth, paths: () => paths };
}

describe('伙伴与职业战技演出', () => {
  it('每位伙伴都有独立配置，职业技采用职业的动作和图案', () => {
    const looks = ALL_HERO_IDS.map(id => combatStyle(technique(id))!);
    expect(looks).toEqual(ALL_HERO_IDS.map(id => signatures[id]));
    expect(new Set(looks.map(s => JSON.stringify(s))).size).toBe(ALL_HERO_IDS.length);
    expect(new Set(looks.map(s => s.rhythm)).size).toBe(7);
    expect(new Set(looks.map(s => s.motif)).size).toBe(22);
    const jobs = Object.keys(CAREER_ARTS) as Career[];
    expect(new Set(jobs.map(c => combatStyle(technique('zhao',c))!.motif)).size).toBe(jobs.length);
  });

  it('蓄力、出手、命中与收势有序，两种朝向的笔触都能独立绘制', () => {
    const cues = [...ALL_HERO_IDS.map(id => technique(id)),
      ...(Object.keys(CAREER_ARTS) as Career[]).map(c => technique('zhao', c))];
    for (const cue of cues) {
      const release = releaseTime(cue);
      expect(release).toBeGreaterThan(0);
      expect(release).toBeLessThan(cue.impact);
      const end = { ...cue, progress: 1 };
      expect(actorAdvance(end)).toBeCloseTo(0);
      expect(actorLift(end)).toBeCloseTo(0);
      for (const [a,b] of [[from, to], [to, from], [from, {...from, y: 110}]]) {
        const p = pen();
        for (const progress of [release * .6, (release + cue.impact) / 2, cue.impact, .78, 1]) {
          paintAction(p.ctx, actionLayout({ ...cue, progress }, a, b, false));
          expect(p.depth()).toBe(0);
        }
        expect(p.paths()).toBeGreaterThan(0);
      }
    }
  });

  it('闪避离开落点，不震停，不会在目标上播放命中贴图；简化演出不画笔触', () => {
    const cue = technique('thor');
    const miss = { ...cue, hit: false, progress: cue.impact };
    expect(impactPause(miss, false)).toBe(0);
    const target = cue.before.units.find(u => u.id === cue.target)!;
    const pos = stageActor(target, miss, 1280, 720);
    expect(pos.x).toBeGreaterThan(pos.anchor.x);
    expect(actionLayout(miss, from, to, false).sprite.visible).toBe(false);
    const simplified = actionLayout({ ...cue, progress: cue.impact }, from, to, true);
    const p = pen();
    paintAction(p.ctx, simplified);
    expect(p.paths()).toBe(0);
    expect(simplified.style).toBeUndefined();
    expect(simplified.sprite.visible).toBe(true);
  });

  it('两个视角都在赵云专属技命中前结束旋枪，保持平刺贯穿命中停顿', () => {
    const cue = technique('zhao');
    const at = (progress: number) => zhaoThrust({ ...cue, progress }, 'zhao');
    expect(at(cue.impact * .8)).toBeUndefined();
    expect(at(cue.impact * .88)).toBe('extend');
    expect(at(cue.impact)).toBe('extend');
    expect(at(cue.impact + (1 - cue.impact) * .24)).toBe('recover');
    expect(zhaoThrust({ ...cue, mode: 'art', progress: cue.impact }, 'zhao')).toBeUndefined();
  });

  it('守住两侧站位，按任务选择近景地面', () => {
    const cue = technique('zhao');
    const counter = { ...cue, actor: cue.target, target: cue.actor, mode: 'attack' as const };
    const right = cue.before.units.find(u => u.id === counter.actor)!;
    expect(stageActor(right, counter,1280,720).side).toBe(-1);
    expect(combatStyle(counter)).toBeUndefined();
    expect([groundRow('training'),groundRow('beacon'),groundRow('foundry'),groundRow('kiln')]).toEqual([0,1,2,3]);
  });

  it('回锋追加的回血只结算一次，不重播攻击', () => {
    const b = technique('zhao','fencer').before;
    const actor = b.units.find(u => u.id === 'zhao')!;
    Object.assign(actor, {x: 6, y: 4, hp: 10, accuracy: 200, artUses: 1});
    Object.assign(b.units.find(u => u.id === 'e1')!, {x: 6, y: 5, hp: 80, maxHp: 80});
    const command = { type:'COMBAT', id:actor.id, target:'e1', mode:'art' } as const;
    const steps = directExchange(buildPlayback(b, battleReducer(b,command),command));
    const heals = steps.filter(s => s.kind === 'heal');
    expect(heals).toHaveLength(1);
    const [heal] = heals;
    expect(heal.secondary).toBe(true);
    expect(combatStyle(heal)).toBeUndefined();
    expect(heal.duration).toBeLessThan(800);
    expect(heal.after.units.find(u => u.id === actor.id)!.hp).toBeGreaterThan(actor.hp);
  });
});
