import { skillSummary, effectiveAid } from '../game/battle';
import { Cross, Flag, Footprints, MoveUpRight, Sparkles, Swords, Timer, Undo2, Zap } from 'lucide-react';
import {
  CORPS,
  fieldNodes,
  operable,
  rallyRecipients,
  beaconAction,
  rescueDeadline,
} from '../game/expedition';
import { abilityFor, artCost, artRange, artSummary, artUses } from '../game/career-arts';
import { HEROES } from '../game/data';
import {
  actionUsable,
  alive,
  available,
  distance,
  rangeFor,
  rescuedCount,
  targetLegal,
  wagonAdvance,
} from '../game/battle';
import type { Battle, BattleAction, BattleIntent, Unit } from '../game/types';
import { useState } from 'react';

export function UnitCommands({
  battle,
  unit,
  locked,
  choose,
  act,
}: {
  battle: Battle;
  unit: Unit;
  locked: boolean;
  choose: (intent: BattleIntent) => void;
  act: (action: BattleAction) => void;
}) {
  const [confirmExit, setConfirmExit] = useState(false);
  const [skipRescue, setSkipRescue] = useState<string | null>(null);
  if (!unit.hero) return null;
  const hero = HEROES[unit.hero],
    can = available(battle, unit) && !locked;
  const signalKey = unit.id + '/' + battle.serial;
  if (
    skipRescue === signalKey &&
    can &&
    battle.mission === 'beacon' &&
    !battle.cache &&
    fieldNodes(battle).some((n) => n.id === 'signal' && operable(battle, unit, n))
  )
    return (
      <div className="exit-confirm" role="group" aria-label="发信号前确认">
        <p>
          小艇还在礁石边。第 {rescueDeadline} 轮结束前可派人到中桥东侧 J6
          操作绞盘。现在发信号将结束战斗，错过救援。
        </p>
        <button className="button full primary" onClick={() => setSkipRescue(null)}>
          先去救援
        </button>
        <button className="text-button" onClick={() => act({ type: 'OPERATE', id: unit.id, node: 'signal' })}>
          仍然发信号
        </button>
      </div>
    );
  const attackTargets = battle.units.filter((target) => targetLegal(battle, unit, target, 'attack')).length;
  const [minSkill, maxSkill] = rangeFor(unit, 'skill');
  const art = abilityFor(unit, 'art');
  const artTargets =
    art &&
    battle.units.filter(
      (target) =>
        targetLegal(battle, unit, target, 'art') &&
        (art.kind !== 'heal' || effectiveAid(battle, unit, target, 'art')),
    ).length;
  const skillTargets = battle.units.filter(
    (target) =>
      targetLegal(battle, unit, target, 'skill') &&
      (hero.signature.kind !== 'heal' || effectiveAid(battle, unit, target)),
  ).length;
  return (
    <div className="unit-commands">
      <button
        className="local-command"
        disabled={!can || unit.moved || unit.root > 0}
        onClick={() => choose('move')}
      >
        <Footprints size={17} />
        <span>
          移动
          <small>
            {unit.moved ? '本回合已移动' : unit.root > 0 ? '定身中' : `最多${unit.move}格 · 选择蓝色地块`}
          </small>
        </span>
      </button>
      <button
        className="local-command attack-command"
        disabled={!can || !actionUsable(unit, 'attack')}
        onClick={() => choose('attack')}
      >
        <Swords size={17} />
        <span>
          攻击
          <small>
            {unit.range.join('—')}格 · {attackTargets ? `${attackTargets}个可选目标` : '查看当前位置射程'}
          </small>
        </span>
      </button>
      <button
        className="local-command skill-command"
        disabled={!can || !actionUsable(unit, 'skill')}
        onClick={() => choose('skill')}
        title={skillSummary(unit)}
      >
        <Sparkles size={17} />
        <span>
          {hero.signature.name}
          <small>
            {minSkill === maxSkill ? minSkill : minSkill + '–' + maxSkill}格 · {unit.skills}/{unit.maxSkills}
            次 ·{' '}
            {hero.signature.kind === 'heal' && !skillTargets ? '暂无需要援护者' : skillTargets + '个可选目标'}
          </small>
        </span>
      </button>
      {art && unit.career && (
        <button
          className="local-command art-command"
          disabled={!can || !actionUsable(unit, 'art')}
          onClick={() => choose('art')}
          title={artSummary(unit.career, unit.magic)}
        >
          <Zap size={17} />
          <span>
            {art.name}{' '}
            <em>
              职业技 {artUses(unit)}/{art.uses}
            </em>
            <small>
              {artRange(unit.career)} · {artCost(unit.career, unit.magic)}
            </small>
            <small>
              {!artUses(unit)
                ? '本战已使用'
                : art.kind === 'damage' && !unit.magic && unit.disarm
                  ? '缴械中'
                  : !actionUsable(unit, 'art')
                    ? unit.magic
                      ? '术式次数不足'
                      : '装备耐久不足'
                    : art.description + ' · ' + (artTargets ? artTargets + '个目标' : '暂无目标')}
            </small>
          </span>
        </button>
      )}
      <div className="local-command-pair">
        <button
          className="local-command"
          disabled={!can || unit.potions <= 0 || unit.hp === unit.maxHp}
          onClick={() => act({ type: 'POTION', id: unit.id })}
        >
          <Cross size={16} />
          <span>
            药剂 <em>×{unit.potions}</em>
          </span>
        </button>
        <button className="local-command" disabled={!can} onClick={() => act({ type: 'WAIT', id: unit.id })}>
          <Timer size={16} />
          <span>待命</span>
        </button>
      </div>
      {battle.field && can && (
        <div className="local-context-actions">
          {fieldNodes(battle)
            .filter((n) => operable(battle, unit, n))
            .map((n) => (
              <button
                key={n.id}
                className="local-command"
                onClick={() => {
                  if (n.id === 'signal' && !battle.cache && battle.turn <= rescueDeadline)
                    setSkipRescue(signalKey);
                  else act({ type: 'OPERATE', id: unit.id, node: n.id });
                }}
              >
                <Zap size={16} />
                {battle.mission === 'beacon' ? beaconAction(battle, n)
                  : n.id === 'heater' ? '护送暖炉车 · 最多3格'
                  : n.id === 'gauge' ? '交回水压表'
                  : '操作' + n.name}
              </button>
            ))}
          <button
            className="local-command"
            disabled={!battle.field.charges || !rallyRecipients(battle, unit).length}
            title={CORPS[battle.field.corps].effect}
            onClick={() => act({ type: 'RALLY', id: unit.id })}
          >
            <Flag size={16} />
            <span>
              {CORPS[battle.field.corps].name}
              <small>
                余{battle.field.charges}次 · 受益{rallyRecipients(battle, unit).length}人 · 消耗行动
              </small>
            </span>
          </button>
        </div>
      )}
      {unit.start && can ? (
        <button
          className="local-command undo-command"
          onClick={() => act({ type: 'CANCEL_MOVE', id: unit.id })}
        >
          <Undo2 size={15} />
          <span>撤销移动</span>
        </button>
      ) : null}
      {battle.mission === 'bridge' && can ? (
        <div className="local-context-actions">
          {!battle.device && distance(unit, { x: 10, y: 2 }) <= (unit.hero === 'natasha' ? 2 : 1) ? (
            <button
              className="local-command"
              onClick={() => act({ type: 'INTERACT', id: unit.id, what: 'device' })}
            >
              <Zap size={16} />
              <span>关闭调配器</span>
            </button>
          ) : null}
          {!battle.cache && distance(unit, { x: 3, y: 7 }) <= 1 ? (
            <button
              className="local-command"
              onClick={() => act({ type: 'INTERACT', id: unit.id, what: 'cache' })}
            >
              <Cross size={16} />
              <span>取回药箱</span>
            </button>
          ) : null}
          {battle.units
            .filter((u) => u.side === 'neutral' && alive(u) && distance(unit, u) <= 1)
            .map((w) => {
              const advance = wagonAdvance(battle, w, 3);
              return (
                <button
                  key={w.id}
                  className="local-command"
                  disabled={!advance}
                  onClick={() => act({ type: 'INTERACT', id: unit.id, what: 'escort', target: w.id })}
                >
                  <MoveUpRight size={16} />
                  <span>
                    护送{w.name}
                    <small>
                      {advance
                        ? `前进${advance}格${w.x + advance >= 12 ? ' · 安全抵达' : ''}`
                        : '前路受阻，请先让路'}
                    </small>
                  </span>
                </button>
              );
            })}
          {unit.hero === 'lan' && unit.x >= 12 && [4, 5].includes(unit.y) ? (
            <button
              className="local-command exit-command"
              disabled={rescuedCount(battle) < 1}
              onClick={() => setConfirmExit(true)}
            >
              <Flag size={16} />
              <span>完成撤离</span>
            </button>
          ) : null}
          {confirmExit ? (
            <div className="exit-confirm" role="group" aria-label="撤离前确认">
              <p>
                已救 {rescuedCount(battle)}/2 辆车。{!battle.device ? '调配器尚未关闭。' : '调查证据已取得。'}
                {!battle.cache ? '药箱尚未取回。' : '药箱已取回。'}确认后结束本场战斗。
              </p>
              <button
                className="button full primary"
                onClick={() => act({ type: 'INTERACT', id: unit.id, what: 'exit' })}
              >
                确认撤离
              </button>
              <button className="text-button" onClick={() => setConfirmExit(false)}>
                继续调查
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <p className="local-range-note">
        {unit.moved ? '红色：当前位置的攻击射程' : '蓝色：移动 · 红色边缘：移动后可攻击'}
        <br />
        选择“攻击”可查看当前射程。
      </p>
    </div>
  );
}
