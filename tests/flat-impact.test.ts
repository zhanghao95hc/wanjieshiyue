import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Board } from '../src/components/Board';
import { AnimatedUnitArt, CombatEffects } from '../src/components/CombatAnimation';
import { createBattle } from '../src/game/battle';
import { newCampaign } from '../src/game/campaign';
import { directExchange } from '../src/game/director';
import type { PlaybackCue } from '../src/game/playback';
import type { Unit } from '../src/game/types';

function encounter(changes: Partial<PlaybackCue> = {}): PlaybackCue {
  const before = createBattle(newCampaign(), 'training');
  Object.assign(before.units.find(u => u.id === 'zhao')!, { x: 6, y: 4 });
  Object.assign(before.units.find(u => u.id === 'e1')!, { x: 6, y: 5, hp: 18, shield: 5 });
  const after = structuredClone(before);
  Object.assign(after.units.find(u => u.id === 'e1')!, { hp: 0, shield: 0 });
  const [, attack] = directExchange([{
    id: 'impact', actor: 'zhao', target: 'e1', kind: 'strike', hit: true, critical: true,
    label: '', detail: '', amount: 18, effect: 'slash', duration: 1500, impact: .53, before, after,
  }]);
  return { ...attack, progress: attack.impact, ...changes };
}

function frame(step: PlaybackCue | null, unit: Unit, reduced = false) {
  const sprite = renderToStaticMarkup(createElement(AnimatedUnitArt, { unit, cue: step, facing: 1, reduced }));
  return Number(sprite.match(/data-frame="(\d+)"/)?.[1]);
}

function board(cue: PlaybackCue, reduced = false) {
  const ignore = () => {};
  return renderToStaticMarkup(createElement(Board, {
    battle: cue.progress < cue.impact ? cue.before : cue.after,
    cue, reduced, paused: true, grid: true, zoom: 1, locked: true, threat: false,
    commandsOpen: false, controlsVisible: false, mode: 'attack', intent: 'move', selected: null, target: null,
    onCell: ignore, onHover: ignore, onAction: ignore, onIntent: ignore, onClearTarget: ignore, onDismissCommands: ignore,
  }));
}

describe('平面交战姿态与受击反馈', () => {
  it('致命命中后不经过回正帧，接续倒地与退场', () => {
    const cue = encounter();
    const target = cue.before.units.find(u => u.id === cue.target)!;
    const attack = [0, .35, .9].map(t =>
      frame({ ...cue, progress: cue.impact + (1 - cue.impact) * t }, target));
    const fall = [0, .25, .7].map(progress => frame({ ...cue, kind: 'down', progress, actor: undefined }, target));
    expect([...attack, ...fall]).toEqual([18, 19, 21, 21, 22, 23]);
  });

  it('赵云旋枪后以平刺命中再收势，弓兵待命和山贼收势均不会误摆姿势', () => {
    const cue = encounter(), actor = cue.before.units.find(u => u.id === cue.actor)!;
    expect(frame(cue, actor)).toBe(9);
    const skill = { ...cue, mode: 'skill' as const };
    expect(frame({ ...skill, progress: cue.impact * .8 }, actor)).toBe(15);
    expect(frame(skill, actor)).toBe(9);
    expect(frame({ ...skill, progress: .72 }, actor)).toBe(16);
    const bandit = { ...actor, portrait: 'bandit' as const };
    expect(frame({ ...cue, mode: 'skill', progress: .72 }, bandit)).toBe(17);
    const archer = { ...actor, portrait: 'archer' as const };
    expect(frame({ ...cue, kind: 'wait' }, archer)).toBe(frame(null, archer));
    expect(frame(null, { ...actor, portrait: 'natasha' })).toBe(11);
  });

  it('同列接敌的朝向一直保留到退场，护盾和生命的变化只在命中时出现', () => {
    const cue = encounter();
    const before = board({ ...cue, progress: cue.impact - .01 });
    expect(before).not.toContain('hp-lost');
    expect(before).not.toContain('action-result');
    const impact = board(cue);
    expect(impact).toContain('data-paused="true"');
    expect(impact).toContain('hp-lost');
    expect(impact).toContain('护盾 −5');
    expect(impact).toContain('暴击 18');
    const down = board({ ...cue, actor: undefined, kind: 'down', before: cue.after, impact: 1 });
    for (const html of [before, impact, down]) {
      expect(html).toMatch(/data-unit="zhao"[^>]*data-facing="1"[^>]*data-stacked="left"/);
      expect(html).toMatch(/data-unit="e1"[^>]*data-facing="-1"/);
    }
  });

  it('完全吸收与治疗区分显示，命中前闪避已启动，减弱动态保留结果并消除位移', () => {
    const cue = encounter({ amount: 0, critical: false });
    const unit = cue.after.units.find(u => u.id === cue.target)!;
    unit.hp = 18;
    const shield = renderToStaticMarkup(createElement(CombatEffects, { battle: cue.after, cue }));
    expect(shield).toContain('抵挡');
    expect(shield).not.toContain('−0');
    unit.hp = 20;
    expect(board({ ...cue, kind: 'heal', amount: 2, effect: 'heal' })).toContain('hp-gained');
    const miss = { ...cue, after: cue.before, hit: false };
    expect(board({ ...miss, progress: cue.impact * .9 })).toContain('dodging');
    const reduced = board(miss, true);
    expect(reduced).toContain('闪避');
    expect(reduced).not.toContain('--flat-motion:');
    expect(reduced).not.toContain('action-ink');
    expect(reduced).not.toContain('hp-lost');
  });
});
