import { createElement } from 'react';
import { readFileSync } from 'node:fs';
import { decodeSave } from '../src/game/storage';
import { renderToStaticMarkup as html } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Board } from '../src/components/Board';
import { SpatialBoard } from '../src/components/SpatialBoard';
import { Inspector } from '../src/components/Inspector';
import { CombatPreview } from '../src/components/CombatPreview';
import { Recon, predictedOrder } from '../src/components/Recon';
import { newCampaign } from '../src/game/campaign';
import { createBattle } from '../src/game/battle';
import type { Battle } from '../src/game/types';

const noop = () => {};
function props(battle: Battle) {
  return {
    battle,
    selected: null,
    target: null,
    mode: 'attack' as const,
    intent: 'move' as const,
    commandsOpen: false,
    controlsVisible: false,
    locked: false,
    threat: false,
    grid: true,
    onCell: noop,
    onHover: noop,
    zoom: 1,
    cue: null,
    onIntent: noop,
    onDismissCommands: noop,
    onClearTarget: noop,
    onAction: noop,
    paused: false,
    reduced: false,
    fast: false,
    onFast: noop,
    onPause: noop,
    onSkip: noop,
    onReady: noop,
  };
}

describe('精英界面使用同一实时状态', () => {
  it('敌情按本局规则提示水压表、暖炉车和双点值守，旧战局不展示新增任务', () => {
    const c = decodeSave(readFileSync(new URL('../docs/潮痕工坊_章节起点.json', import.meta.url), 'utf8'))!;
    for (const [mission, marker] of [
      ['foundry', '水压表回 B5'],
      ['kiln', '护送暖炉车'],
      ['beacon', '绞盘 J6 与灯塔 M6'],
    ] as const) {
      const battle = createBattle(
        { ...c, difficulty: 'standard', expedition: { ...c.expedition!, mission } },
        mission,
      );
      const render = () => html(createElement(Recon, { battle, onLocate: noop }));
      expect(render()).toContain(marker);
      if (mission === 'beacon') {
        battle.field!.held = 1;
        expect(render()).toContain('接应完成');
      }
      delete battle.field!.staged;
      expect(render()).not.toContain(marker);
    }
  });
  it('平面棋子、空间锚点、敌情、定位提示、检查器同步展示共鸣及破解方法', () => {
    const battle = createBattle(newCampaign('standard'), 'bridge');
    const unit = battle.units.find((u) => u.id === 'e5')!;
    for (const [turn, device, mark] of [
      [1, false, '蓄势'],
      [2, false, '共鸣'],
      [2, true, '断流'],
    ] as const) {
      Object.assign(battle, { turn, device });
      for (const board of [
        html(createElement(Board, props(battle))),
        html(createElement(SpatialBoard, props(battle))),
      ]) {
        expect(board.match(/class="elite-badge"/g)).toHaveLength(1);
        expect(board).toContain('>' + mark + '<');
      }
      const recon = html(createElement(Recon, { battle, onLocate: noop }));
      const inspector = html(createElement(Inspector, { battle, unit }));
      for (const panel of [recon, inspector]) {
        expect(panel).toContain('共鸣脉冲');
        expect(panel).toContain('>' + mark + '<');
        expect(panel).toContain(device ? '共鸣不会恢复' : '关闭 K3 调配器');
      }
      expect(predictedOrder(battle, unit, false)?.title).toContain(mark);
    }
  });

  it('预览按打击方向区分共鸣反击与断流弱点，旧战局保持原面板', () => {
    const battle = createBattle(newCampaign('standard'), 'bridge');
    battle.turn = 2;
    const unit = battle.units.find((u) => u.id === 'natasha')!;
    const target = battle.units.find((u) => u.id === 'e5')!;
    Object.assign(unit, { x: 10, y: 4 });
    const render = () =>
      html(
        createElement(CombatPreview, {
          battle,
          unit,
          target,
          mode: 'attack',
          locked: false,
          back: noop,
          act: noop,
        }),
      );
    expect(render()).toContain('反击 · 共鸣脉冲 · 伤害 +3');
    battle.device = true;
    expect(render()).toContain('我方 · 共鸣脉冲 · 伤害 +2');
    delete battle.elites;
    expect(render()).not.toContain('elite-forecast');
    expect(html(createElement(Board, props(battle)))).not.toContain('elite-badge');
    expect(html(createElement(Recon, { battle, onLocate: noop }))).not.toContain('elite-state');
  });
});
