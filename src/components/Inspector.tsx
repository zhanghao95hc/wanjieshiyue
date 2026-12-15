import { skillSummary } from '../game/battle';
import { Heart, Info, Sparkles, Swords, Target, X } from 'lucide-react';
import { HEROES } from '../game/data';
import { attackSpeed, skillPower, shieldPower, supportFor, terrainBonus, enemyPlan } from '../game/battle';
import { artUses, artSummary, CAREER_ARTS } from '../game/career-arts';
import { useMemo } from 'react';
import type { Battle, Unit } from '../game/types';
import { Portrait } from './Portrait';
import { EliteState } from './EliteState';
import { actorArt, equipmentLabel } from '../game/actor-art';

export function HpBar({ hp, max, shield = 0 }: { hp: number; max: number; shield?: number }) {
  return <div className="hp-block"><div><span>HP</span><b>{hp}<small> / {max}</small>{shield > 0 ? <em>护盾 {shield}</em> : null}</b></div><div className="hp-track"><i style={{ width: `${hp / max * 100}%`, background: hp / max < .3 ? '#d48e66' : undefined }} /></div></div>;
}
export function Inspector({ battle, unit, onClose }: { battle: Battle; unit?: Unit; onClose: () => void }) {
  const plan = useMemo(() => {
    if (unit?.side !== 'enemy' || unit.hp <= 0 || unit.escaped || battle.status !== 'playing') return null;
    const acted = battle.phase === 'enemy' &&
      battle.units.filter(u => u.side === 'enemy').slice(0, battle.cursor).some(u => u.id === unit.id);
    return { ...enemyPlan(battle, unit), acted };
  }, [battle, unit]);
  const heading = <div className="inspector-heading">单位资料<button type="button" aria-label="收起资料" onClick={onClose}><X size={16}/></button></div>;
  if (!unit) return <aside className="inspector empty-inspector">{heading}<div className="section-rule">战术手记</div><Target size={42} strokeWidth={1} /><h2>选择一位伙伴</h2><p>点击地图人物或底部肖像，行动选项会出现在人物旁边。</p><ol><li>蓝色：移动</li><li>红色：攻击</li><li>绿色：援护</li><li>条纹：敌方威胁</li></ol></aside>;
  const hero = unit.hero ? HEROES[unit.hero] : null, support = supportFor(battle, unit), cover = terrainBonus(battle, unit);
  return <aside className="inspector" key={unit.id}>
    {heading}
    <div className={`inspector-art ${unit.side}`}><Portrait id={actorArt(unit)} variant="dialogue" /><span className="art-vignette" /><span className="unit-origin">{hero?.origin ?? (unit.id === 'heater' ? '霜渡 · 供暖车队' : unit.side === 'neutral' ? '北境迁民 · 护送目标' : '敌方部队')}</span></div>
    <div className="inspector-paper">
      <div className="unit-heading"><span className={`class-seal ${unit.side}`}><Swords size={20} /></span><div><h2>{unit.name}</h2><p>{unit.role}</p></div><span className="side-label">{unit.side === 'enemy' ? '敌方' : unit.side === 'neutral' ? '中立' : unit.acted ? '已行动' : '可行动'}</span></div>
      <HpBar hp={unit.hp} max={unit.maxHp} shield={unit.shield} />
      <EliteState battle={battle} unit={unit}/>
      {plan && <section className="inspector-status" aria-label="敌方意图" style={{ fontSize: 12, color: '#684527', lineHeight: 1.65 }}>
        <strong>{plan.order.title} · {plan.acted ? '本轮已行动' : plan.intent}</strong>
        {!plan.acted && plan.best && <div>命中 {plan.best.attack.hit}% · 伤害 {plan.best.attack.damage}
          {plan.best.attack.hits > 1 ? ' × 2' : ''}（护盾吸收前）</div>}
        <div>{plan.order.detail}</div>
        {!plan.acted && <div>其他单位行动后将重新判断。</div>}
      </section>}
      {hero ? <blockquote>“{hero.quote}”</blockquote> : null}
      <div className="section-rule">能力</div>
      <dl className="stat-grid"><div><dt>攻击</dt><dd>{unit.power}<small>{unit.magic ? '术式' : '物理'}</small></dd></div><div><dt>速度</dt><dd>{unit.speed}</dd></div><div><dt>防御</dt><dd>{unit.def}{support.defense ? <em>+{support.defense}</em> : null}</dd></div><div><dt>魔防</dt><dd>{unit.res}{support.defense ? <em>+{support.defense}</em> : null}</dd></div><div><dt>射程</dt><dd>{unit.range[0] === unit.range[1] ? unit.range[0] : unit.range.join('—')}</dd></div><div><dt>移动</dt><dd>{unit.move}</dd></div></dl>
      <p className="attack-speed-detail">攻击速度 <b>{attackSpeed(unit)}</b> = 速度{unit.speed} − 负重惩罚{unit.speed - attackSpeed(unit)}<br />力量{unit.strength ?? unit.power} · 装备重量{unit.weight}；攻速差≥4可追击。</p>
      {cover.defense ? <p className="bond-active">掩护：双防+2、回避+10。</p> : null}
      {unit.training ? <p className="bond-active">{unit.training === 'attack' ? hero?.signature.kind === 'heal' ? '进攻研修 · 攻击+2' : '进攻研修 · 攻击+2，个人战技再+2' : `守护研修 · ${shieldPower(unit) ? `个人援护恢复${skillPower(unit)}、护盾${shieldPower(unit)}` : `个人战技${unit.maxSkills}次`}`}</p> : null}
      {support.hit || support.defense ? <p className="bond-active"><Heart size={12} />羁绊支援：{[support.hit && `命中+${support.hit}`, support.defense && `双防+${support.defense}`].filter(Boolean).join('、')}</p> : null}
      <div className="weapon-line"><Swords size={14} /><span>{equipmentLabel(unit)}</span><small>{unit.magic ? '次数' : '耐久'} {unit.durability}/{unit.maxDurability}</small></div>
      {hero ? <div className="inspector-skill"><div className="section-rule">个人战技 · {unit.skills}/{unit.maxSkills}</div><h3><Sparkles size={15} />{hero.signature.name}</h3><p>{skillSummary(unit)}</p><p className="inspector-action-hint"><Info size={14} />点击角色旁的菜单选择行动。</p></div> : <p className="neutral-description">{unit.id === 'heater' ? '每轮派一名相邻伙伴主动护送，前进最多3格。抵达所选阀门一格内即送达。可以接受援护，损毁则失败。' : unit.side === 'neutral' ? '3格内有伙伴、2格内无敌人时，回合末前进1格。相邻伙伴可以主动护送至多3格。可以接受援护。' : '已在地图上标出该敌人的威胁范围。注意射程、武器与控制状态。'}</p>}
      {unit.career && <div className="inspector-skill">
        <div className="section-rule">职业战技 · {artUses(unit)}/{CAREER_ARTS[unit.career].uses}</div>
        <h3><Sparkles size={15} />{CAREER_ARTS[unit.career].name}</h3>
        <p>{artSummary(unit.career,unit.magic)}</p>
      </div>}
      {(unit.disarm > 0 || unit.root > 0 || unit.burn > 0 || unit.armorBreak) ? <p className="inspector-status">{unit.disarm > 0 ? '缴械：不能使用物理武器，至下次行动结束。' : ''}{unit.root > 0 ? '定身：不能移动，仍可原地攻击，至下次行动结束。' : ''}{unit.burn > 0 ? '灼烧：下次行动后受到3伤害。' : ''}{unit.armorBreak ? '破甲：物防−4，至下次行动结束。' : ''}</p> : null}
    </div>
  </aside>;
}
