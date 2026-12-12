import { ArrowLeft, Heart, Shield, Sparkles, Swords } from 'lucide-react';
import { abilityFor, artCost, artRange, artUses } from '../game/career-arts';
import { available, effectiveAid, targetLegal, terrainBonus } from '../game/battle';
import { projectCombat } from '../game/combat-projection';
import { EliteForecast } from './EliteState';
import { Portrait } from './Portrait';
import { actorArt } from '../game/actor-art';
import type { Battle, BattleAction, Mode, Unit } from '../game/types';

function ProjectedGauge({ unit, hp }: { unit: Unit; hp: number }) {
  const width = (value: number) => `${100 * Math.max(0, Math.min(value, unit.maxHp)) / unit.maxHp}%`;
  return (
    <i className="forecast-gauge" data-recovery={hp > unit.hp} aria-hidden="true">
      <i style={{ width: width(Math.max(unit.hp, hp)) }} />
      <i style={{ width: width(Math.min(unit.hp, hp)) }} />
    </i>
  );
}

export function CombatPreview({
  battle,
  unit,
  target,
  mode,
  locked,
  back,
  act,
}: {
  battle: Battle;
  unit: Unit;
  target: Unit;
  mode: Mode;
  locked: boolean;
  back: () => void;
  act: (action: BattleAction) => void;
}) {
  const projection = projectCombat(battle, unit, target, mode),
    { f } = projection,
    ability = abilityFor(unit, mode);
  const { possibleCounter: counter, conditionalCounter: conditional } = projection;
  const ineffective = f.heal && !effectiveAid(battle, unit, target, mode);
  return (
    <div className="combat-forecast" data-support={f.heal}>
      <div className="forecast-scroll">
        <button className="text-button prediction-back" onClick={back}>
          <ArrowLeft size={14} />
          重新选择目标
        </button>
        <div className="section-rule">{f.heal ? '援护预测' : '交战预测'}</div>
        <div className="prediction-opponents">
          <span className="forecast-fighter">
            <Portrait id={actorArt(unit)} face className="forecast-face" />
            {unit.name}
            <small>{ability?.name ?? unit.weapon}</small>
          </span>
          {f.heal ? <Heart size={18} /> : <Swords size={18} />}
          <span className="forecast-fighter">
            <Portrait id={actorArt(target)} face className="forecast-face" />
            {target.name}
            <small>
              HP {target.hp}/{target.maxHp}
            </small>
          </span>
        </div>
        {mode === 'art' && unit.career && <p className="prediction-note">职业技 · {artRange(unit.career)} · {ability?.description}</p>}
        <div className="prediction-numbers">
          <div>
            <small>{f.heal ? '恢复' : '伤害'}</small>
            <strong>
              {f.damage}
              {f.hits > 1 ? <em>×{f.hits}</em> : null}
            </strong>
          </div>
          <div>
            <small>命中</small>
            <strong>
              {f.hit}
              <em>%</em>
            </strong>
          </div>
          <div>
            <small>暴击</small>
            <strong>
              {f.crit}
              <em>%</em>
            </strong>
          </div>
        </div>
        {target.shield > 0 && !f.heal ? (
          <p className="prediction-note">目标护盾先吸收{target.shield}点伤害。</p>
        ) : null}
        {!f.heal && <EliteForecast battle={battle} unit={target} attack={f.elite} counter={counter?.elite} />}
        <div className="counter-line">
          <Shield size={14} />
          <span>
            {counter
              ? `${conditional ? '未命中时反击' : '敌方反击'}：${counter.damage}${counter.hits > 1 ? '×2' : ''}伤害 · ${counter.hit}%命中 · ${counter.crit}%暴击`
              : f.heal
                ? '援护不触发反击'
                : '目标无法反击'}
          </span>
        </div>
        {projection.area.length > 0 && (
          <div className="area-results">
            <b>{f.heal ? '相邻援护' : '命中后波及'}</b>
            {projection.area.map(({ unit: u, hp, shield }) => (
              <div key={u.id}>
                <span>
                  {String.fromCharCode(65 + u.x)}
                  {u.y + 1} · {u.name}
                </span>
                <span>
                  HP {u.hp} → {hp}
                  {u.shield !== shield && ` · 盾 ${u.shield} → ${shield}`}
                </span>
              </div>
            ))}
          </div>
        )}
        {f.effect ? (
          <p className="effect-note">
            <Sparkles size={14} />
            {f.effect}
          </p>
        ) : null}
        {!f.heal ? (
          <div className="forecast-speed">
            <span>
              我方攻速 <b>{projection.actorAS}</b>
            </span>
            <span>
              敌方攻速 <b>{projection.targetAS}</b>
            </span>
            <small>{projection.speedNote}</small>
          </div>
        ) : null}
        {!f.heal ? (
          <ol className="forecast-sequence" aria-label="预计出手顺序">
            {projection.sequence.map((step, i) => (
              <li key={i}>
                <b>
                  {i + 1} · {step.label}
                </b>
                <span>
                  {step.name} · {step.damage}伤害
                </span>
              </li>
            ))}
          </ol>
        ) : null}
        <div className="forecast-health">
          <span>
            {unit.name}
            <b>
              HP {unit.hp} → {projection.actorHp}
            </b>
            <ProjectedGauge unit={unit} hp={projection.actorHp} />
            {projection.actorShield !== unit.shield && (
              <small>
                护盾 {unit.shield} → {projection.actorShield}
              </small>
            )}
          </span>
          <span>
            {target.name}
            <b>
              HP {target.hp} → {projection.targetHp}
            </b>
            <ProjectedGauge unit={target} hp={projection.targetHp} />
            {projection.targetShield !== target.shield ? (
              <small>
                护盾 {target.shield} → {projection.targetShield}
              </small>
            ) : null}
          </span>
        </div>
        {!f.heal && (
          <p className="projection-assumption">
            假设双方命中且不暴击，倒下后停止出手。
            {projection.conditionalCounter ? '先手落空时，敌方仍可反击。' : ''}
            {terrainBonus(battle, target).defense ? '目标在掩护中：双防+2、回避+10。' : ''}
          </p>
        )}
        {projection.lethalRisk ? (
          <p className="lethal-warning" role="status">
            有撤退风险：未命中或敌方暴击可能使{unit.name}倒下。
          </p>
        ) : null}
      </div>
      <button
        className="button primary full"
        disabled={locked || ineffective || !available(battle, unit) || !targetLegal(battle,unit,target,mode)}
        onClick={() => act({ type: 'COMBAT', id: unit.id, target: target.id, mode })}
      >
        {f.heal ? <Heart size={17} /> : <Swords size={17} />}
        {ineffective ? '无需援护' : mode === 'art' ? '确认职业战技' : f.heal ? '确认援护' : mode === 'skill' ? '施展战技' : '确认攻击'}
      </button>
      <p className="small-print">
        {ineffective
          ? '此次援护没有效果，请重新选择目标。不会消耗行动或次数。'
          : mode === 'art' && unit.career
            ? `职业技 ${artUses(unit)} → ${artUses(unit)-1} 次 · ${artCost(unit.career,unit.magic)} · 结束行动`
          : mode === 'skill'
            ? `消耗1次个人战技${f.heal ? '' : unit.magic ? '与1次术式' : '与3点耐久'}，结束本次行动。`
            : '按实际出手次数消耗耐久或术式次数。'}
      </p>
    </div>
  );
}
