import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { loadGame, recoverySaves, saveGame } from '../game/storage';

export class GameRecovery extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) { console.error('游戏界面已进入恢复模式', error, info.componentStack); }
  render() {
    if (!this.state.failed) return this.props.children;
    const saves = [loadGame(), ...recoverySaves()].filter((x, i, all) => x && all.findIndex(y => JSON.stringify(y) === JSON.stringify(x)) === i);
    return <main className="recovery-screen"><div className="paper-panel"><h1>旅程暂时停在这里</h1><p>界面遇到了异常。可以重新打开标题，或恢复最近一次有效进度。</p><button className="button primary" onClick={() => location.reload()}>重新打开游戏</button>{saves.map((save, i) => save ? <button key={i} className="button full" onClick={() => { if (saveGame(save)) location.reload(); }}>恢复备份 {i + 1} · {save.name} · {save.battle ? `第${save.battle.turn}回合` : '学宫与剧情'}</button> : null)}<p>已有有效存档仍保存在当前浏览器中。</p></div></main>;
  }
}
