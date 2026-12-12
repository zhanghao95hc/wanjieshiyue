import { eliteStance } from '../game/elites';
import type { BattleCore, Unit } from '../game/types';
import './elite-state.css';

type Props = { battle: BattleCore; unit: Unit };

export function EliteBadge({ battle, unit }: Props) {
  const stance = eliteStance(battle, unit);
  if (!stance) return null;
  const label = stance.name + ' · ' + stance.state + '。' + stance.hint;
  return (
    <span className="elite-badge" data-stance={stance.tone} role="img" aria-label={label} title={label}>
      {stance.mark}
    </span>
  );
}

export function EliteState({ battle, unit }: Props) {
  const stance = eliteStance(battle, unit);
  if (!stance) return null;
  return (
    <div className="elite-state" data-stance={stance.tone}>
      <strong>
        <b>{stance.mark}</b>
        {stance.name}
      </strong>
      <span>{stance.state}</span>
      <small>{stance.hint}</small>
    </div>
  );
}

export function EliteForecast({
  battle,
  unit,
  attack,
  counter,
}: Props & { attack?: string; counter?: string }) {
  const stance = eliteStance(battle, unit);
  if (!stance) return null;
  return (
    <div className="elite-state elite-forecast" data-stance={stance.tone}>
      {attack && <strong>我方 · {attack}</strong>}
      {counter && <strong>反击 · {counter}</strong>}
      {!attack && !counter && <strong>{stance.name} · 本次无修正</strong>}
      <small>{stance.hint}</small>
    </div>
  );
}
