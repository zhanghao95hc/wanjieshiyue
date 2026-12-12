import { describe, expect, it } from 'vitest';
import { createBattle } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';
import type { PlaybackCue } from '../src/game/playback';
import { effectFor } from '../src/game/playback';
import { flatBoardLayout, flatShot } from '../src/components/Board';
import { playbackTick } from '../src/game/playback-clock';
import { actionLayout, flatActionLayout } from '../src/game/action-effects';
import { actorAdvance, attackPose, flatAttackPose, reaction, releaseTime, usesProjectile } from '../src/game/motion';
import { expeditionPose } from '../src/game/animation-assets';

const battle = createBattle(newCampaign(), 'training');
const cue = (progress: number, props: Partial<PlaybackCue> = {}): PlaybackCue => ({
  kind: 'strike', id: 'qa', hit: true, effect: 'slash', mode: 'attack',
  label: '', detail: '', actor: 'zhao', target: 'e1', before: battle, after: battle,
  duel: { left: 'zhao', right: 'e1' }, impact: .53, duration: 1320, progress, ...props,
});

describe('交战播放时钟', () => {
  it.each([false, true])('交替倍速无倒退，慢帧也只触发一次出手和命中，暴击 %s', critical => {
    const step = cue(0, { critical });
    let elapsed = 0, progress = 0, releases = 0, hits = 0;
    for (let i = 0; i < 120 && progress < 1; i++) {
      const time = playbackTick(step, elapsed, [16, 67, 0, 32, 9][i % 5], i % 3 !== 0, false);
      expect(time.progress).toBeGreaterThanOrEqual(progress);
      if (time.release) releases++;
      if (time.contact) {
        expect(time.progress).toBe(step.impact);
        hits++;
      }
      ({ elapsed, progress } = time);
    }
    expect([progress, releases, hits]).toEqual([1, 1, 1]);
  });
  it('短停耗时只属于交战播放时钟，简化演出和未命中不短停', () => {
    const step = cue(.53);
    const at = step.impact * step.duration;
    expect(playbackTick(step, at, 45, false, false).progress).toBe(step.impact);
    expect(playbackTick(step, at, 45, false, true).progress).toBeGreaterThan(step.impact);
    expect(playbackTick({ ...step, hit: false }, at, 45, false, false).progress).toBeGreaterThan(step.impact);
    expect(playbackTick(step, at + 32, 0, true, false).progress).toBe(step.impact);
  });
});

describe('两种战场共用的出手与反应', () => {
  it.each(['zhao', 'natasha', 'harry'])('%s 的 4 格和 6 格出手帧对齐，演出结束时回到格心', actor => {
    const step = cue(0, { actor });
    const launch = { ...step, progress: releaseTime(step) };
    expect(attackPose(launch)).toBe(2);
    expect(flatAttackPose(launch)).toBe(3);
    expect(actorAdvance(step)).toBeCloseTo(0);
    expect(actorAdvance({ ...step, progress: 1 })).toBeCloseTo(0);
  });
  it('近战先收力再接触，闪避提前离开原位；命中前绝不后仰', () => {
    expect(actorAdvance(cue(.25))).toBeLessThan(0);
    expect(actorAdvance(cue(.53))).toBeGreaterThan(.4);
    expect(reaction(cue(.47)).offset).toBe(0);
    expect(reaction(cue(.47, { hit: false })).offset).toBeGreaterThan(0);
    expect(reaction(cue(1, { hit: false })).offset).toBeCloseTo(0);
  });
  it('致命受击保持负伤姿势，随后直接进入倒下帧', () => {
    const after = structuredClone(battle);
    after.units.find(u => u.id === 'e1')!.hp = 0;
    const step = cue(.99, { after });
    expect(reaction(step).frame).toBe(18);
    expect(expeditionPose('e1', step, 'south')).toBe(3);
    expect(expeditionPose('e1', { ...step, kind: 'down' }, 'south')).toBe(7);
  });
  it('能在相邻格攻击的弩手也有飞行帧', () => {
    const actor = { ...battle.units[0], hero: 'alu' as const, magic: false, range: [1, 2] as [number, number] };
    expect(usesProjectile(actor, 'attack')).toBe(true);
    expect(effectFor(actor, { actor: 'alu', kind: 'strike', mode: 'attack' })).toBe('arrow');
    expect(expeditionPose('alu', cue(.265, { actor: 'alu' }))).toBe(5);
  });
});

describe('特效锚点与取景', () => {
  const p = { x: 70, y: 220, height: 140 }, q = { ...p, x: 440 };
  const arrow = cue(.45, { actor: 'natasha', effect: 'arrow', impact: .6 });
  it('反击镜像，弧线高于直线，弹道从出手点精确到达受击点', () => {
    const a = actionLayout(arrow, p, q, false), b = actionLayout(arrow, q, p, false);
    expect(a.path(.5).y).toBeLessThan((a.hand.y + a.centre.y) / 2);
    expect(a.path(.5).x + b.path(.5).x).toBeCloseTo(p.x + q.x);
    expect(a.sprite.side).toBe(-b.sprite.side);
    expect(a.path(0)).toEqual(a.hand);
    expect(a.path(1).x).toBeCloseTo(a.centre.x);
    expect(a.path(1).y).toBeCloseTo(a.centre.y);
    expect(actionLayout(arrow, p, q, true).sprite.visible).toBe(false);
  });
  it('落地术式固定在目标脚下，落空时无命中图层', () => {
    const root = actionLayout({ ...arrow, effect: 'root', progress: .6 }, p, q, false);
    expect(root.projectile).toBe(false);
    expect(root.centre.y).toBeGreaterThan(q.y - .1 * q.height);
    expect(root.sprite.frame).toBe(3);
    expect(actionLayout({ ...arrow, hit: false, progress: .6 }, p, q, false).sprite.visible).toBe(false);
  });
  it('同列交战分开双方，反击、撤退不换镜头，回场恢复原倍率', () => {
    const b = structuredClone(battle);
    Object.assign(b.units.find(u => u.id === 'zhao')!, { x: 5, y: 4 });
    Object.assign(b.units.find(u => u.id === 'e1')!, { x: 5, y: 5 });
    const step = cue(.53, { before: b, after: b });
    const fx = flatActionLayout(b, step, false)!;
    expect(fx.from.x).toBeLessThan(fx.to.x);
    const { bounds } = flatBoardLayout(b.mission, 1);
    const shot = (extra: Partial<PlaybackCue>) => flatShot(b, { ...step, ...extra }, bounds);
    expect(shot({})).toEqual(shot({ actor: 'e1', target: 'zhao' }));
    expect(shot({})).toEqual(shot({ kind: 'down' }));
    expect(shot({ kind: 'camera-out', progress: 1 })).toMatchObject({ transform: 'scale(1)' });
  });
});
