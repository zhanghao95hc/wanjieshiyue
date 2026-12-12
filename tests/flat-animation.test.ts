import { createElement } from 'react';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Board, flatBoardLayout } from '../src/components/Board';
import { AnimatedUnitArt, CombatEffects } from '../src/components/CombatAnimation';
import { actorArt } from '../src/game/actor-art';
import { animationUrl, expeditionActor } from '../src/game/animation-assets';
import { createBattle } from '../src/game/battle';
import { BATTLEFIELDS, tokenStyle } from '../src/game/battlefield';
import { newCampaign } from '../src/game/campaign';
import { ALL_HERO_IDS } from '../src/game/data';
import { directExchange } from '../src/game/director';
import type { PlaybackCue } from '../src/game/playback';
import type { MissionId, Unit } from '../src/game/types';

const battle = createBattle(newCampaign(), 'training');
const hero = battle.units.find((u) => u.id === 'zhao')!;
const enemy = battle.units.find((u) => u.id === 'e1')!;
const cue = (progress: number, changes: Partial<PlaybackCue> = {}): PlaybackCue => ({
  id: 'sample',
  kind: 'strike',
  actor: hero.id,
  target: enemy.id,
  before: battle,
  after: battle,
  effect: 'slash',
  label: '',
  detail: '',
  impact: 0.53,
  duration: 1550,
  progress,
  amount: 8,
  hit: true,
  ...changes,
});
function art(unit: Unit, step: PlaybackCue | null) {
  return html(createElement(AnimatedUnitArt, { unit, cue: step, facing: -1 }));
}
function effects(step: PlaybackCue) {
  return html(createElement(CombatEffects, { battle, cue: step }));
}
function board(step: PlaybackCue) {
  const noop = () => {};
  return html(
    createElement(Board, {
      battle,
      cue: step,
      selected: hero.id,
      target: null,
      mode: 'attack',
      intent: 'move',
      commandsOpen: false,
      controlsVisible: false,
      locked: true,
      threat: false,
      grid: true,
      zoom: 1,
      onCell: noop,
      onHover: noop,
      onIntent: noop,
      onDismissCommands: noop,
      onClearTarget: noop,
      onAction: noop,
    }),
  );
}

describe('平面战场的图集与落脚点', () => {
  it.each(Object.keys(BATTLEFIELDS) as MissionId[])(
    '%s 第一排与左右边缘预留最大动作范围，格子仍为正方形',
    (mission) => {
      const map = BATTLEFIELDS[mission];
      const token = tokenStyle(mission, { x: 0, y: 0 });
      const { stage, board } = flatBoardLayout(mission, 1.35);
      const ratio = (percent: unknown) => parseFloat(String(percent)) / 100;
      const foot = (ratio(token.top) + 0.78 * ratio(token.height)) * map.height;
      const first = (ratio(token.left) + 0.5 * ratio(token.width)) * map.width;
      const last = first + 13 * map.cellSize;
      const width = map.width / ratio(board.width);
      const height = map.height / ratio(board.height);
      const [w, h] = String(stage.aspectRatio).split('/').map(Number);
      expect(width / height).toBeCloseTo(w / h);
      expect(foot + ratio(board.top) * height).toBeGreaterThanOrEqual(147 + 14);
      expect(first + ratio(board.left) * width).toBeGreaterThanOrEqual(122 + 14);
      expect(width - (last + ratio(board.left) * width)).toBeGreaterThanOrEqual(122 + 14);
    },
  );

  it('每张伙伴、敌将、普通敌军及车队图集均按本身的行列播放', () => {
    const actors: Unit[] = [
      ...ALL_HERO_IDS.map((id) => ({ ...hero, id, portrait: id, hero: id })),
      ...(['bandit', 'archer', 'mage', 'wagon'] as const).map((portrait) => ({
        ...enemy,
        id: portrait,
        portrait,
      })),
      ...['e5', 'keeper-north', 'keeper-south', 'courier', 'overseer', 'fogmaster'].map((id) => ({
        ...enemy,
        id,
      })),
    ];
    for (const unit of actors) {
      const sheet = actorArt(unit);
      const columns = expeditionActor(sheet) ? 4 : 6;
      const rows = columns === 4 || sheet === 'wagon' ? 2 : 4;
      const target = { actor: 'attacker', target: unit.id };
      const steps = [
        null,
        cue(0.3, { kind: 'move', actor: unit.id }),
        cue(0.85, target),
        cue(0.99, { ...target, kind: 'down' }),
      ];
      if (sheet !== 'wagon') steps.push(cue(0.6, { actor: unit.id, mode: 'art' }));
      for (const step of steps) {
        const sprite = art(unit, step);
        expect(sprite).toContain(animationUrl(sheet));
        expect(sprite).toContain('background-size:' + columns + '00% ' + rows + '00%');
        const frame = Number(sprite.match(/data-frame="(\d+)"/)?.[1]);
        expect(frame).toBeGreaterThanOrEqual(0);
        expect(frame).toBeLessThan(columns * rows);
        const coordinates = sprite.match(/background-position:([\d.]+)% ([\d.]+)%/)!;
        expect(Number(coordinates[1])).toBeCloseTo(((frame % columns) / (columns - 1)) * 100);
        expect(Number(coordinates[2])).toBeCloseTo((Math.floor(frame / columns) / (rows - 1)) * 100);
      }
    }
  });

  it('路线折返与纵向移动保留正确朝向，到达落点后收步', () => {
    const path = [
      { x: 2, y: 2 },
      { x: 1, y: 2 },
      { x: 1, y: 3 },
      { x: 2, y: 3 },
    ];
    const moving = (p: number) => cue(p, { kind: 'move', path, target: undefined });
    const facing = (p: number) => board(moving(p)).split('data-unit="zhao"')[1].split('data-frame=')[0];
    expect(facing(0.1)).toContain('scaleX(-1)');
    expect(facing(0.45)).toContain('scaleX(-1)');
    expect(facing(0.72)).toContain('scaleX(1)');
    expect(art(hero, moving(0.95))).toBe(art(hero, null));
  });
});

describe('平面战场交战时序', () => {
  it('闪避时不闪现伤帧或命中特效，车队、普通敌军、同伴一致', () => {
    for (const unit of [hero, enemy, { ...enemy, id: 'cart', portrait: 'wagon' as const }]) {
      const target = { actor: 'attacker', target: unit.id };
      expect(art(unit, cue(0.72, { ...target, hit: false }))).toBe(art(unit, null));
      expect(art(unit, cue(0.72, target))).not.toBe(art(unit, null));
    }
    const miss = effects(cue(0.72, { hit: false }));
    expect(miss).toContain('闪避');
    expect(miss).not.toContain('battle-effect');
    expect(board(cue(0.72, { hit: false }))).toContain('--flat-motion:');
  });

  it('镜头切换不重复出招，近战仅在命中时点后播放打击特效', () => {
    const [entry, attack, exit] = directExchange([cue(0)]);
    expect(effects({ ...entry, progress: 0.6 })).toBe('');
    expect(effects({ ...exit, progress: 0.6 })).toBe('');
    expect(effects({ ...attack, progress: attack.impact - 0.01 })).toBe('');
    expect(effects({ ...attack, progress: attack.impact })).toContain('data-effect="slash" data-frame="3"');
  });

  it('远程释放、飞行、命中三段与共用时点一致', () => {
    const shot = (progress: number) =>
      effects(cue(progress, { actor: 'harry', effect: 'arcane', impact: 0.64 }));
    expect(shot(0.31)).toBe('');
    expect(shot(0.32)).toContain('data-frame="0"');
    expect(shot(0.63)).toContain('data-frame="2"');
    expect(shot(0.64)).toContain('data-frame="3"');
  });

  it('只赋予护盾时显示护盾值，避免显示零治疗', () => {
    const after = structuredClone(battle);
    after.units.find((u) => u.id === hero.id)!.shield = 4;
    const result = effects(cue(0.78, { after, kind: 'heal', effect: 'shield', target: hero.id, amount: 0 }));
    expect(result).toContain('护盾 4');
    expect(result).not.toContain('+0');
  });
});
