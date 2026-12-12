import { useState } from 'react';
import { Crosshair, Footprints, Flag, ShieldAlert, Swords } from 'lucide-react';
import { actorArt, principal, type Principal } from '../game/actor-art';
import { cellStyle } from '../game/battlefield';
import { alive, distance, enemyPlan, key } from '../game/battle';
import { gridLabel } from '../game/enemy-tactics';
import type { Battle, Unit, Point } from '../game/types';
import { Portrait } from './Portrait';
import { EliteState } from './EliteState';
import { eliteStance } from '../game/elites';
import './recon.css';

const notes: Record<Principal, string> = {
  oracle: '守在东岸，队伍靠近后会出击。派人引开执事，掩护队长与车队撤离。',
  courier: '持有密令。限时击退信使即可结束本战，无需清场。',
  north: '执掌北闸。击退后需派人复位闸台，赫敏可隔两格操作。',
  south: '执掌南闸。击退后仍需复位南闸，留意另一侧守军。',
  fogmaster: '他会守住灯塔附近。派人牵制，等南北双灯都亮再靠近发信号，无需击退。',
  foreman: '先暖泵房时需击退监工并打开北阀。病舍线以南阀旁值守为先。',
};
function missionNote(battle: Battle, rank: Principal) {
  const field = battle.field;
  if (!field?.staged) return notes[rank];
  if (rank === 'north' || rank === 'south') {
    const gate = rank === 'north' ? '北闸' : '南闸';
    return '击退守卫再复位' + gate + '。' +
      (battle.reinforcements ? '' : '首闸复位会引来巡兵，最迟第 4 回合抵达。') +
      '最后开闸者带水压表回 B5 一格内交表。';
  }
  if (rank === 'foreman') {
    return '每轮可由一名相邻伙伴护送暖炉车前进至多 3 格。保全炉车，送至' +
      (field.priority === 'ward' ? '南阀一格内，开阀并值守两轮。' : '北阀一格内，开阀并击退监工。');
  }
  if (rank === 'fogmaster') {
    if (field.held) return '接应完成。在 M6 一格内发信号即可，无需击退守塔人。';
    return (battle.reinforcements ? '' : '双灯齐亮会引来援军，最迟第 4 回合抵达。') +
      '点亮双灯后，绞盘 J6 与灯塔 M6 一格内各留一人，守到敌方阶段结束再发信号。无需击退守塔人。';
  }
  return notes[rank];
}
type Section = 'all' | 'priority' | 'attack';
export function Recon({ battle, onLocate }: { battle: Battle; onLocate: (unit: Unit) => void }) {
  const [filter, setFilter] = useState<Section>('all');
  const enemies = battle.units.filter((u) => u.side === 'enemy' && alive(u));
  const orders = enemies.map((u, index) => ({ u, index, plan: enemyPlan(battle, u), rank: principal(u) }));
  const threats = orders.filter(({ plan }) => plan.best).length;
  const priority = orders.filter((row) => row.rank).length;
  const visible = orders.filter(
    ({ plan, rank }) => filter === 'all' || (filter === 'priority' ? rank : plan.best),
  );
  const sections: [Section, string, number][] = [
    ['all', '行动顺序', orders.length],
    ['attack', '预计交战', threats],
    ['priority', '关键敌人', priority],
  ];
  return (
    <section className="recon">
      <div className="recon-intro">
        <span>第 {battle.turn} 回合</span>
        <strong>{threats} 名敌人可发动攻击</strong>
      </div>
      <p>按当前站位逐人推演。移动、撤退或援军到达后，敌人会重新判断。</p>
      <nav aria-label="敌情筛选">
        {sections.map(([value, label, n]) => (
          <button type="button" key={value} onClick={() => setFilter(value)} aria-pressed={filter === value}>
            {label} <b>{n}</b>
          </button>
        ))}
      </nav>
      <div className="recon-orders">
        {!visible.length && (
          <p>
            {filter === 'priority'
              ? '当前没有在场的关键敌人。'
              : filter === 'attack'
                ? '按当前站位，暂时没有敌人可以出手。'
                : '敌人已全部退场。'}
          </p>
        )}
        {visible.map(({ u, index, plan, rank }) => {
          const { best, order, intent } = plan;
          const damage = best?.attack;
          return (
            <article className="recon-row" data-enemy={u.id} key={u.id}>
              <div className="recon-mini">
                <Portrait id={actorArt(u)} face />
                <em>{String(index + 1).padStart(2, '0')}</em>
              </div>
              <div className="recon-body">
                <div className="recon-head">
                  <strong>
                    {rank && <Flag size={14} aria-label="关键敌人" />}
                    {u.name}
                  </strong>
                  <span>
                    {gridLabel(u)} · {order.title}
                  </span>
                </div>
                <span className="recon-vitals">
                  HP {u.hp}/{u.maxHp}
                  {u.shield > 0 ? '　盾 ' + u.shield : ''}　{u.magic ? '术式' : '物理'}{' '}
                  {u.range[0] === u.range[1] ? u.range[0] : u.range.join('–')} 格
                </span>
                <p className={best ? 'recon-strike' : 'recon-move'}>
                  {best ? <Swords size={14} /> : <ShieldAlert size={14} />}
                  {intent}
                </p>
                {damage && (
                  <p className="recon-damage">
                    每击 {damage.damage} 点{damage.hits > 1 ? ' × ' + damage.hits : ''} · 命中 {damage.hit}% ·
                    暴击 {damage.crit}%{damage.elite && ' · 已计入' + damage.elite}
                  </p>
                )}
                <p>{order.detail}</p>
                {rank && <p className="recon-mission">{missionNote(battle, rank)}</p>}
              </div>
              <button
                type="button"
                className="recon-locate"
                aria-label={'定位' + u.name + ' ' + gridLabel(u)}
                onClick={() => onLocate(u)}
              >
                <Crosshair size={16} />
                定位
              </button>
              <EliteState battle={battle} unit={u} />
            </article>
          );
        })}
      </div>
      <p className="recon-note">
        预计伤害按普通命中计算，护盾优先抵消。选择「定位」查看威胁范围。脚印是预计落点，准星是可能受击的目标。
      </p>
    </section>
  );
}
export function predictedOrder(battle: Battle | null | undefined, unit: Unit | undefined, locked: boolean) {
  if (
    !battle ||
    locked ||
    battle.phase !== 'player' ||
    battle.status !== 'playing' ||
    !unit ||
    unit.side !== 'enemy' ||
    !alive(unit)
  )
    return;
  const { best, destination, intent, order } = enemyPlan(battle, unit);
  const stance = eliteStance(battle, unit);
  return { unit, destination, intent, title: stance ? order.title + ' · ' + stance.mark : order.title, best };
}
export type PredictedOrder = ReturnType<typeof predictedOrder>;
type PinProps = { order: NonNullable<PredictedOrder> };
export function OrderHint({ order: { unit, intent, title, best } }: PinProps) {
  return (
    <span className="order-hint" role="status">
      <b>
        {unit.name} · {title}
      </b>
      　预计{intent}
      {best && (
        <strong>
          　{best.attack.damage} × {best.attack.hits}　命中 {best.attack.hit}%
        </strong>
      )}
    </span>
  );
}
export function OrderPins({
  order: { unit, destination, best },
  mission,
  spatial = false,
}: PinProps & { mission: Battle['mission']; spatial?: boolean }) {
  const pin = (at: Point, attack = false) => (
    <span
      className={'order-pin ' + (attack ? 'order-risk' : 'order-stop')}
      style={spatial ? undefined : cellStyle(mission, at)}
      data-world-marker={spatial ? key(at) : undefined}
      data-position={key(at)}
    >
      {attack ? <Crosshair size={18} /> : <Footprints size={17} />}
    </span>
  );
  return (
    <div aria-hidden="true" className={'order-pins' + (spatial ? ' in-world' : '')}>
      {distance(unit, destination) > 0 && pin(destination)}
      {best && pin(best.target, true)}
    </div>
  );
}
