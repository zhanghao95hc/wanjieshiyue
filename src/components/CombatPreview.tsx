import { ArrowLeft, Heart, Shield, Sparkles, Swords } from 'lucide-react';
import { HEROES } from '../game/data';
import { available, effectiveAid, terrainBonus } from '../game/battle';
import { projectCombat } from '../game/combat-projection';
import type { Battle, BattleAction, Mode, Unit } from '../game/types';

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
    hero = unit.hero ? HEROES[unit.hero] : null;
  const { possibleCounter: counter, conditionalCounter: conditional } = projection;
  const ineffective = f.heal && !effectiveAid(battle, unit, target);
  return (
    <div className="combat-forecast">
      <div className="forecast-scroll">
        <button className="text-button prediction-back" onClick={back}>
          <ArrowLeft size={14} />
          重新选择目标
        </button>
        <div className="section-rule">{f.heal ? '援护预测' : '交战预测'}</div>
        <div className="prediction-opponents">
          <span>
            {unit.name}
            <small>{mode === 'skill' ? hero?.signature.name : unit.weapon}</small>
          </span>
          {f.heal ? <Heart size={18} /> : <Swords size={18} />}
          <span>
            {target.name}
            <small>
              HP {target.hp}/{target.maxHp}
            </small>
          </span>
        </div>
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
        disabled={locked || ineffective || !available(battle, unit)}
        onClick={() => act({ type: 'COMBAT', id: unit.id, target: target.id, mode })}
      >
        {f.heal ? <Heart size={17} /> : <Swords size={17} />}
        {ineffective ? '无需援护' : f.heal ? '确认援护' : mode === 'skill' ? '施展战技' : '确认攻击'}
      </button>
      <p className="small-print">
        {ineffective
          ? '此次援护没有效果，请重新选择目标。不会消耗行动或次数。'
          : mode === 'skill'
            ? `消耗1次战技${!unit.magic && !f.heal ? '与3点耐久' : ''}，结束本次行动。`
            : '按实际出手次数消耗耐久或术式次数。'}
      </p>
    </div>
  );
}
