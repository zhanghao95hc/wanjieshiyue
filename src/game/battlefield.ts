import type { BattleCore, MissionId, Point } from './types';

// Keep the complete original painting, but project its calibrated ground seams
// onto equal square cells. The image, hit areas, highlights and feet share this
// surface; character sprites are rendered separately without deformation.
function squareBattlefield(columns: readonly number[], rows: readonly number[]) {
  const cellSize = 106;
  const squareColumns = columns.map((_, i) => columns[0] + i * cellSize);
  const squareRows = rows.map((_, i) => rows[0] + i * cellSize);
  return {
    width: 1484 + squareColumns.at(-1)! - columns.at(-1)!,
    height: 1060 + squareRows.at(-1)! - rows.at(-1)!,
    tokenSize: 96, cellSize, columns: squareColumns, rows: squareRows,
    artwork: { width: 1484, height: 1060, columns, rows },
  };
}

const GROUNDS = {
  training: squareBattlefield(
    [12, 102, 203, 311, 414, 530, 626, 792, 859, 957, 1073, 1176, 1270, 1380, 1478],
    [55, 150, 243, 300, 399, 492, 590, 690, 752, 848, 947],
  ),
  bridge: squareBattlefield(
    [0, 106, 212, 318, 424, 510, 606, 742, 878, 974, 1080, 1186, 1292, 1398, 1484],
    [0, 106, 212, 318, 448, 516, 584, 742, 848, 954, 1060],
  ),
} as const;

const fullField = squareBattlefield(Array.from({length:15}, (_,i)=>i*106), Array.from({length:11}, (_,i)=>i*106));
export const BATTLEFIELDS = { foundry:fullField, kiln:fullField, beacon:fullField, ...GROUNDS, testimony: GROUNDS.training, warrant: GROUNDS.training };

export function channelTile(mission: MissionId, x: number, y: number) {
  if (x !== 6 && x !== 7) return undefined;
  const rows = mission === 'beacon' ? [2, 5, 8] : mission === 'foundry' ? [3, 7] : mission === 'bridge' ? [4, 5] : null;
  if (rows) return rows.includes(y) ? 'bridge' : 'water';
}

export function backdropProjection(mission: MissionId) {
  const map = BATTLEFIELDS[mission], source = map.artwork;
  const edges = (from: readonly number[], to: readonly number[], sourceSize: number, size: number) => {
    const result = from.map((value, i) => ({ source: value, destination: to[i] }));
    if (from[0] > 0) result.unshift({ source: 0, destination: 0 });
    if (from.at(-1)! < sourceSize) result.push({ source: sourceSize, destination: size });
    return result;
  };
  return {
    columns: edges(source.columns, map.columns, source.width, map.width),
    rows: edges(source.rows, map.rows, source.height, map.height),
  };
}

export function sceneryBlocked(mission: MissionId, x: number, y: number): boolean {
  if (mission === 'beacon') return [0,1,12,13].includes(x) && [0,1,8,9].includes(y);
  if (mission === 'foundry') return [0,13].includes(x) && [0,1,8,9].includes(y);
  if (mission === 'kiln') return [1,2,10,11].includes(x) && [0,9].includes(y);
  if (mission !== 'bridge') {
    // Flower beds and upper/lower practice equipment remain visible and solid.
    if (y === 0 && (x <= 4 || x >= 9)) return true;
    if ([1, 8, 9].includes(y) && (x <= 1 || x >= 12)) return true;
    return false;
  }
  return (x === 0 && y === 0) || (x >= 12 && y >= 8);
}

export function cellBounds(mission: MissionId, point: Point, columns = 1, rows = 1) {
  const map = BATTLEFIELDS[mission];
  return {
    x: map.columns[point.x], y: map.rows[point.y],
    width: map.columns[point.x + columns] - map.columns[point.x],
    height: map.rows[point.y + rows] - map.rows[point.y],
  };
}

export function cellStyle(mission: MissionId, point: Point, columns = 1, rows = 1) {
  const map = BATTLEFIELDS[mission], rect = cellBounds(mission, point, columns, rows);
  return { left: `${rect.x / map.width * 100}%`, top: `${rect.y / map.height * 100}%`, width: `${rect.width / map.width * 100}%`, height: `${rect.height / map.height * 100}%` };
}

export function gridStyle(mission: MissionId) {
  const map = BATTLEFIELDS[mission];
  const tracks = (edges: readonly number[]) => edges.slice(1).map((end, i) => `${end - edges[i]}fr`).join(' ');
  return { ...cellStyle(mission, { x: 0, y: 0 }, map.columns.length - 1, map.rows.length - 1),
    right: 'auto', bottom: 'auto', gridTemplateColumns: tracks(map.columns), gridTemplateRows: tracks(map.rows) };
}

export function tokenStyle(mission: MissionId, point: Point) {
  const map = BATTLEFIELDS[mission], size = map.tokenSize;
  const centreX = map.columns[0] + (point.x + .5) * map.cellSize;
  const centreY = map.rows[0] + (point.y + .5) * map.cellSize;
  return {
    left: `${(centreX - size / 2) / map.width * 100}%`,
    top: `${(centreY - size * .78) / map.height * 100}%`,
    width: `${size / map.width * 100}%`, height: `${size / map.height * 100}%`,
  };
}

export function pointFromArtwork(mission: MissionId, x: number, y: number): Point | null {
  const map = BATTLEFIELDS[mission];
  const column = map.columns.findIndex((end, i) => i > 0 && x >= map.columns[i - 1] && x < end) - 1;
  const row = map.rows.findIndex((end, i) => i > 0 && y >= map.rows[i - 1] && y < end) - 1;
  return column < 0 || row < 0 ? null : { x: column, y: row };
}

// Older saves may place a unit where the original painting has solid scenery.
// Keep their identities, HP and progress; move only those invalid placements.
export function repairSceneryPositions(b: BattleCore) {
  const occupied = new Set(b.units.filter(u => u.hp > 0 && !u.escaped && !sceneryBlocked(b.mission, u.x, u.y)).map(u => `${u.x},${u.y}`));
  for (const u of b.units) {
    if (u.start && sceneryBlocked(b.mission, u.start.x, u.start.y)) u.start = null;
    if (u.hp <= 0 || u.escaped || !sceneryBlocked(b.mission, u.x, u.y)) continue;
    const candidates: Point[] = [];
    for (let y = 0; y < 10; y++) for (let x = 0; x < 14; x++) {
      const water = channelTile(b.mission, x, y) === 'water';
      if (!water && !sceneryBlocked(b.mission, x, y) && !occupied.has(`${x},${y}`)) candidates.push({ x, y });
    }
    candidates.sort((a, c) => (Math.abs(a.x - u.x) + Math.abs(a.y - u.y)) - (Math.abs(c.x - u.x) + Math.abs(c.y - u.y)));
    if (candidates[0]) { u.x = candidates[0].x; u.y = candidates[0].y; u.start = null; occupied.add(`${u.x},${u.y}`); }
  }
}
