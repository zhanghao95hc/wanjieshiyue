import { Flag, MoveUpRight, ShieldCheck } from 'lucide-react';
import { alive, convoyMarchAvailable, rescuedCount, reinforcementTurn, pulseTurn } from '../game/battle';
import type { Battle, BattleAction } from '../game/types';

export function ConvoyMarch({ battle, locked, act }: { battle: Battle; locked: boolean; act: (action: BattleAction) => void }) {
  if (battle.mission !== 'bridge' || battle.status !== 'playing' || battle.units.some(u => u.side === 'enemy' && alive(u))) return null;
  const remaining = battle.units.filter(u => u.side === 'neutral' && alive(u)).length;
  return <div className="convoy-march-banner" role="region" aria-label="清场后车队行军">
    {remaining ? <ShieldCheck size={22} /> : <Flag size={22} />}
    <div><strong>{remaining ? '当前敌人已清除' : `${rescuedCount(battle)}/2辆车已抵达东岸`}</strong>
      <small>{remaining ? '车队可快速前往东岸，不耗行动和回合。' : `让${battle.units.find(u => u.id === 'lan')?.name ?? '队长'}前往东岸道路，选择“完成撤离”。`}{!battle.reinforcements ? ` 第${reinforcementTurn(battle)}回合仍有增援。` : ''}{!battle.device ? ` 机关第${pulseTurn(battle)}回合起生效。` : ''}</small></div>
    {remaining ? <button className="button convoy-march-button" disabled={locked || !convoyMarchAvailable(battle)} onClick={() => act({ type: 'ADVANCE_CONVOY' })}><MoveUpRight size={16} />车队快速行军</button> : null}
  </div>;
}
