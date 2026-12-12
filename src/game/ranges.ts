import { COLS, ROWS, terrainAt } from './data';
import { actionUsable, available, distance, key, lineClear, movement, rangeFor } from './battle';
import type { BattleCore, BattleIntent, Mode, Unit } from './types';

export function actionRange(battle: BattleCore, unit: Unit, mode: Mode, afterMoving = false): Set<string> {
  const cells = new Set<string>();
  if (!actionUsable(unit, mode)) return cells;
  const origins = afterMoving && !unit.moved ? [...movement(battle, unit).keys()] : [key(unit)];
  const [min, max] = rangeFor(unit, mode);
  for (const origin of origins) {
    const [x, y] = origin.split(',').map(Number), from = { x, y };
    for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
      const point = { x: cx, y: cy }, d = distance(from, point);
      if (d < min || d > max || ['water', 'wall'].includes(terrainAt(battle.mission, cx, cy)) || !lineClear(battle, from, point)) continue;
      cells.add(key(point));
    }
  }
  return cells;
}

export function displayedRanges(battle: BattleCore, unit: Unit | undefined, intent: BattleIntent) {
  const move = new Map<string, number>(), attack = new Set<string>();
  if (!unit || !available(battle, unit)) return { move, attack };
  if (intent === 'move' && !unit.moved) return { move: movement(battle, unit), attack: actionRange(battle, unit, 'attack', true) };
  return { move, attack: actionRange(battle, unit, intent === 'skill' ? 'skill' : 'attack') };
}
