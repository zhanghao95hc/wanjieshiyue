import { HEROES } from './data';
import { areaChanges, attackSpeed, forecast, shieldPower } from './battle';
import type { BattleCore, Mode, Unit } from './types';

export function projectCombat(b: BattleCore, actor: Unit, target: Unit, mode: Mode) {
  const f = forecast(b, actor, target, mode),
    sequence: { label: string; name: string; damage: number; hit: number; hp: number }[] = [];
  let actorHp = actor.hp,
    targetHp = target.hp,
    actorShield = actor.shield,
    targetShield = target.shield;
  const signature = mode === 'skill' && actor.hero ? HEROES[actor.hero].signature : undefined;
  const disarm = signature?.effect === 'disarm' && !target.magic;
  const area = f.hit > 0 ? areaChanges(b, target, signature?.tactic) : [];
  const strike = (own: boolean, label: string) => {
    const stats = own ? f : f.counter;
    if (!stats || actorHp <= 0 || targetHp <= 0 || stats.hit === 0) return;
    const shield = own ? targetShield : actorShield,
      absorbed = Math.min(stats.damage, shield),
      damage = stats.damage - absorbed;
    if (own) {
      targetShield -= absorbed;
      targetHp = Math.max(0, targetHp - damage);
    } else {
      actorShield -= absorbed;
      actorHp = Math.max(0, actorHp - damage);
    }
    sequence.push({
      label,
      name: own ? actor.name : target.name,
      damage,
      hit: stats.hit,
      hp: own ? targetHp : actorHp,
    });
  };
  if (f.heal) {
    targetHp += f.damage;
    targetShield = Math.max(target.shield, shieldPower(actor));
    actorHp = area.find((change) => change.unit.id === actor.id)?.hp ?? actorHp;
    if (actor.id === target.id) {
      actorHp = targetHp;
      actorShield = targetShield;
    }
  } else {
    strike(true, '先手');
    if (f.hit > 0 && signature?.tactic === 'brace') actorShield = Math.max(actorShield, 6);
    if (f.hit > 0 && signature?.tactic === 'siphon')
      actorHp = Math.min(actor.maxHp, actorHp + Math.min(8, target.hp - targetHp));
    if (!disarm || f.hit === 0) strike(false, '反击');
    if (f.hits === 2) strike(true, '追击');
    if (f.counter?.hits === 2) strike(false, '反击追击');
  }
  const guaranteedFirstKill = !f.heal && f.hit === 100 && f.damage >= target.hp + target.shield;
  const possibleCounter =
    guaranteedFirstKill || (disarm && f.hit === 100) || !f.counter?.hit ? null : f.counter;
  const conditionalCounter =
    !!possibleCounter && f.hit > 0 && f.hit < 100 && (disarm || f.damage >= target.hp + target.shield);
  const maximumCounter = possibleCounter
    ? possibleCounter.damage * possibleCounter.hits * (possibleCounter.crit > 0 ? 3 : 1)
    : 0;
  // On a possible miss, neither life drain nor the on-hit shield can be relied upon.
  let endurance = actor.hp + actor.shield;
  if (f.hit === 100 && signature?.tactic === 'brace') endurance = actor.hp + Math.max(actor.shield, 6);
  if (f.hit === 100 && signature?.tactic === 'siphon')
    endurance += Math.min(8, actor.maxHp - actor.hp, Math.max(0, f.damage - target.shield));
  return {
    f,
    area,
    possibleCounter,
    sequence,
    actorHp,
    targetHp,
    actorShield,
    targetShield,
    actorAS: attackSpeed(actor),
    targetAS: attackSpeed(target),
    lethalRisk: maximumCounter >= endurance,
    conditionalCounter,
    speedNote:
      mode === 'skill'
        ? '战技不追击；普通攻击需攻速差≥4且剩余耐久≥2。'
        : f.hits === 2
          ? '我方攻速领先至少4点，可在反击后追击。'
          : f.counter?.hits === 2
            ? '敌方攻速领先至少4点，可能追加一次反击。'
            : '攻速差未达到4，或剩余耐久不足2，不发生追击。',
  };
}
