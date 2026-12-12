import { OrderPins, type PredictedOrder } from './Recon';
import { principal } from '../game/actor-art';
import { EliteBadge } from './EliteState';
import { fieldNodes, fieldMarker, beaconTideRows } from '../game/expedition';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Cross, Radio, ShieldAlert } from 'lucide-react';
import { COLS, ROWS, TERRAIN_LABEL, terrainAt } from '../game/data';
import { isAid } from '../game/career-arts';
import { alive, at, available, key, targetLegal, threatCells, pulseTurn, reinforcementTurn } from '../game/battle';
import type { Battle, BattleAction, BattleIntent, MissionId, Mode, Point, Unit } from '../game/types';
import { AnimatedUnitArt, CombatEffects } from './CombatAnimation';
import { movingPoint } from '../game/playback';
import { cinematicEase, reaction, strikeTravel, usesProjectile } from '../game/motion';
import type { PlaybackCue } from '../game/playback';
import { BATTLEFIELDS, cellStyle, gridStyle, tokenStyle } from '../game/battlefield';
import { actionRange, displayedRanges } from '../game/ranges';
import { ActionPopover } from './ActionPopover';
import { BoardBackdrop } from './BoardBackdrop';

// Cell centres are foot positions. The tallest atlas pose rises 147 map pixels,
// well beyond the first row's 53 px half-cell. Reserve space outside the grid,
// leaving the painting, cell buttons, overlays and actors on one shared plane.
export function flatBoardLayout(mission: MissionId, zoom: number) {
  const map = BATTLEFIELDS[mission], half = map.cellSize / 2;
  const headroom = map.tokenSize * 1.72, reach = map.tokenSize * 1.45;
  const left = Math.max(0, reach - map.columns[0] - half);
  const right = Math.max(0, reach - (map.width - map.columns.at(-1)!) - half);
  const top = Math.max(0, headroom - map.rows[0] - half);
  const width = map.width + left + right, height = map.height + top;
  return {
    stage: {
      aspectRatio: `${width} / ${height}`, '--zoom': zoom,
      '--stage-ratio': width / height, '--stage-columns': width / map.cellSize,
    } as React.CSSProperties,
    board: {
      left: `${left / width * 100}%`, top: `${top / height * 100}%`,
      width: `${map.width / width * 100}%`, height: `${map.height / height * 100}%`,
      '--board-cols': COLS, '--board-rows': ROWS,
    } as React.CSSProperties,
  };
}

function motionFacing(unit: Unit, cue: PlaybackCue | null, other?: Unit) {
  const standby = unit.side === 'enemy' ? -1 : 1;
  if (cue?.actor === unit.id && cue.kind === 'move' && cue.path?.length) {
    // Follow the current segment, retaining the last horizontal direction on turns.
    const edge = Math.min(cue.path.length - 2, Math.floor(cue.progress / .9 * (cue.path.length - 1)));
    for (let i = edge; i >= 0; i--) {
      const dx = cue.path[i + 1].x - cue.path[i].x;
      if (dx) return Math.sign(dx);
    }
  }
  return other && other.x !== unit.x ? Math.sign(other.x - unit.x) : standby;
}

function artMotion(unit: Unit, cue: PlaybackCue | null, other?: Unit): React.CSSProperties {
  if (!cue) return {};
  if (cue.target === unit.id) {
    if (cue.kind === 'down') return { opacity: 1 - cinematicEase((cue.progress - .65) / .35) };
    if (cue.kind === 'spawn') return { opacity: cinematicEase((cue.progress - cue.impact) / .4) };
  }
  if (!other || other === unit) return {};
  const offset = cue.target === unit.id && (cue.kind === 'strike' || cue.kind === 'damage')
    ? -reaction(cue).offset * 8
    : cue.actor === unit.id && cue.kind === 'strike' && !usesProjectile(unit, cue.mode)
      ? strikeTravel(cue) * 4 : 0;
  if (!offset) return {};
  const dx = other.x - unit.x, dy = other.y - unit.y;
  const scale = offset / Math.max(1, Math.hypot(dx, dy));
  return { '--flat-motion': `${scale * dx}% ${scale * dy}%` } as React.CSSProperties;
}

const Token = memo(function Token({ unit, selected, target, battle, onSelect, candidate, cue }: { unit: Unit; selected: boolean; target: boolean; battle: Battle; onSelect: (point: Point) => void; candidate: '' | 'attack-candidate' | 'heal-candidate'; cue: PlaybackCue | null }) {
  const moving = cue?.actor === unit.id && cue.kind === 'move';
  const position = moving ? movingPoint(cue) ?? unit : unit;
  const other = battle.units.find(u => u.id === (cue?.actor === unit.id ? cue?.target : cue?.target === unit.id ? cue.actor : ''));
  const facing = motionFacing(unit, cue, other);
  const struck = cue?.target === unit.id && ['strike', 'damage'].includes(cue.kind) && cue.progress >= cue.impact;
  const down = cue?.target === unit.id && cue.kind === 'down';
  const active = cue?.actor === unit.id || cue?.target === unit.id;
  return <div className={`unit-token ${unit.side} ${unit.acted ? 'spent' : ''} ${selected ? 'selected' : ''} ${target ? 'targeted' : ''} ${candidate} ${active ? 'performing' : ''} ${struck ? cue?.hit === false ? 'dodging' : 'struck' : ''} ${down ? 'retreating' : ''}`}
    style={{ ...tokenStyle(battle.mission, position), zIndex: active ? 60 : 20 + Math.round(position.y), ...artMotion(unit, cue, other) }} data-unit={unit.id} data-principal={principal(unit)}>
    <span className="unit-ring" /><AnimatedUnitArt unit={unit} cue={cue} facing={facing} />
    <button className="token-select" tabIndex={-1} style={{ left: `${(1 - BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize) * 50}%`, top: `${(.78 - BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize / 2) * 100}%`, width: `${BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize * 100}%`, height: `${BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize * 100}%`, right: 'auto', bottom: 'auto' }} aria-label={`选择${unit.name}`} onClick={() => onSelect({ x: unit.x, y: unit.y })} disabled={!!cue} />
    <span className="unit-name">{unit.name}</span>
    <EliteBadge battle={battle} unit={unit}/>
    <span className="mini-hp"><i style={{ width: `${unit.hp / unit.maxHp * 100}%`, background: unit.hp < unit.maxHp * 0.3 ? '#e1a070' : undefined }} /></span>
    <span className="unit-status">{unit.disarm ? <b>缴</b> : null}{unit.root ? <b>定</b> : null}{unit.burn ? <b>灼</b> : null}{unit.armorBreak ? <b>破</b> : null}{unit.shield ? <b className="shield-status">盾{unit.shield}</b> : null}</span>
  </div>;
});
interface Props { order?:PredictedOrder; locate?:number; battle: Battle; selected: string | null; target: string | null; mode: Mode; intent: BattleIntent; commandsOpen: boolean; controlsVisible: boolean; locked: boolean; threat: boolean; grid: boolean; onCell: (p: Point) => void; onHover: (p: Point) => void; zoom: number; cue: PlaybackCue | null; onIntent: (intent: BattleIntent) => void; onDismissCommands: () => void; onClearTarget: () => void; onAction: (action: BattleAction) => void }
export function Board({ battle, order, locate, selected, target, mode, intent, commandsOpen, controlsVisible, locked, threat, grid, onCell, onHover, zoom, cue, onIntent, onDismissCommands, onClearTarget, onAction }: Props) {
  const viewport = useRef<HTMLDivElement>(null);
  const [focusCell, setFocusCell] = useState('0,0');
  useEffect(() => {
    const root = viewport.current, id = cue?.kind === 'move' ? cue.actor : cue?.target ?? cue?.actor ?? selected;
    if(!id)return;
    const token = root?.querySelector<HTMLElement>(`[data-unit="${id}"]`);
    if (!root || !token) return;
    const a = token.getBoundingClientRect(), r = root.getBoundingClientRect();
    const margin = cue?.target === id ? 110 : Math.max(28, a.width);
    if (a.left < r.left + margin || a.right > r.right - margin || a.top < r.top + margin + 12 || a.bottom > r.bottom - 30)
      root.scrollBy({ left: a.left + a.width / 2 - r.left - r.width / 2, top: a.top + a.height / 2 - r.top - r.height / 2 });
  }, [locate,selected,zoom, cue?.id, cue?.kind === 'move' ? Math.floor(cue.progress * 10) : 0]);
  const nodes = fieldNodes(battle);
  const tides = beaconTideRows(battle);
  const marker = (n: typeof nodes[number]) => fieldMarker(battle,n);
  const unit = battle.units.find(u => u.id === selected);
  const { move, attack } = useMemo(() => displayedRanges(battle, locked ? undefined : unit, intent), [battle, unit, intent, locked]);
  const danger = useMemo(() => {
    const cells = threat ? threatCells(battle) : new Set<string>();
    if (unit?.side === 'enemy' && alive(unit)) actionRange(battle, unit, 'attack', true).forEach(cell => cells.add(cell));
    return cells;
  }, [battle, unit, threat]);
  const healing = unit && intent !== 'move' && isAid(unit,intent);
  const cells = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const p = { x, y }, k = key(p), occupant = at(battle, p), terrain = terrainAt(battle.mission, x, y);
    const canTarget = intent !== 'move' && unit && occupant && available(battle, unit) && targetLegal(battle, unit, occupant, mode);
    const inRange = attack.has(k) && !move.has(k) && (!occupant || (healing ? occupant.side !== 'enemy' : occupant.side === 'enemy'));
    const hazard = (terrain === 'bridge' && tides.includes(y)) || battle.mission === 'bridge' && !battle.device && battle.turn >= pulseTurn(battle) - 1 && terrain === 'bridge';
    const blocked = terrain === 'water' || terrain === 'wall';
    cells.push(<button key={k} type="button" tabIndex={focusCell === k ? 0 : -1} className={`map-cell ${terrain === 'cover' ? 'cover-cell' : ''} ${blocked ? 'scenery-cell' : ''} ${grid && !blocked ? 'show-grid' : ''} ${move.has(k) ? 'movable' : ''} ${danger.has(k) ? 'threatened' : ''} ${inRange && !blocked ? healing ? 'heal-range' : 'attack-range' : ''} ${canTarget ? healing ? 'valid-heal-target' : 'valid-target' : ''} ${occupant?.id === selected ? 'selected-cell' : ''} ${hazard ? 'hazard-cell' : ''}`}
      aria-label={`${String.fromCharCode(65 + x)}${y + 1} ${nodes.filter(n=>n.x===p.x&&n.y===p.y).map(marker).join('')}${tides.includes(p.y) && (p.x===6 || p.x===7) ? ' 本轮涨潮' : ''} ${occupant ? `${occupant.name} ${occupant.hp}/${occupant.maxHp}生命` : TERRAIN_LABEL[terrain]}${move.has(k) ? ' 可移动' : inRange ? healing ? ' 援护范围' : ' 攻击范围' : ''}${danger.has(k) ? ' 敌方威胁' : ''}`}
      data-cell={k} data-occupant={occupant?.id ?? ''} onClick={() => onCell(p)} onMouseEnter={() => onHover(p)} onFocus={() => { setFocusCell(k); onHover(p); }}
      onKeyDown={e => { const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir) return; e.preventDefault(); document.querySelector<HTMLButtonElement>(`[data-cell="${Math.max(0, Math.min(COLS - 1, x + dir[0]))},${Math.max(0, Math.min(ROWS - 1, y + dir[1]))}"]`)?.focus(); }}>
      {canTarget ? <span className="target-corners" /> : null}
      {canTarget ? <span className="target-badge">{healing ? '援护' : '目标'}</span> : null}
      {hazard ? <span className="hazard-badge" title={battle.mission==='beacon'?'本轮涨潮':'桥面脉冲危险'}>{battle.mission==='beacon'?'潮':'!'}</span> : null}
      {terrain === 'cover' ? <span className="cover-badge" aria-hidden="true">掩</span> : null}
      <span className="cell-coordinate">{String.fromCharCode(65 + x)}{y + 1}</span>
    </button>);
  }
  const layout = flatBoardLayout(battle.mission, zoom);
  return <div ref={viewport} className={`map-scroll flat-viewport${zoom > 1 ? ' zoomed' : ''}`}>
    <div className="flat-stage" style={layout.stage}>
    <div className="battle-board" data-mission={battle.mission} data-playing={!!cue} data-action-kind={cue?.kind} style={layout.board}>
      <BoardBackdrop mission={battle.mission} />
      {order && <OrderPins order={order} mission={battle.mission}/> }
      <div className="map-grid board-grid" style={gridStyle(battle.mission)}>{cells}</div>
      {battle.field && <div className="objective-markers" aria-hidden="true">{nodes.map(n=><div key={n.id} className="objective-marker device-marker" style={cellStyle(battle.mission,n)}><Radio/><span>{marker(n)}</span></div>)}</div>}
      {battle.mission === 'testimony' && !battle.reinforcements && <div className="objective-markers" aria-hidden="true"><span className="reinforcement-mark" style={cellStyle(battle.mission, { x: 12, y: 3 })}>东门 · 第3回合来援</span></div>}
      {battle.mission === 'bridge' ? <div className="objective-markers" aria-hidden="true">
        <div className={`objective-marker device-marker ${battle.device ? 'completed' : ''}`} style={cellStyle(battle.mission, { x: 10, y: 2 })}><Radio /><span>{battle.device ? '已关闭' : '调配器'}</span></div>
        {!battle.cache ? <div className="objective-marker cache-marker" style={cellStyle(battle.mission, { x: 3, y: 7 })}><Cross /><span>药箱</span></div> : null}
        <div className="exit-zone" style={cellStyle(battle.mission, { x: 12, y: 4 }, 2, 2)}><ArrowRight /><span>东岸撤离</span></div>
        {!battle.reinforcements && (battle.tactics?.warned || battle.turn >= reinforcementTurn(battle) - 1 || battle.tactics?.preparations.includes('scout')) ? <><span className="reinforcement-mark top" style={cellStyle(battle.mission, { x: 13, y: 1 })}><ShieldAlert />第{reinforcementTurn(battle)}回合增援</span><span className="reinforcement-mark bottom" style={cellStyle(battle.mission, { x: 11, y: 8 })}><ShieldAlert />第{reinforcementTurn(battle)}回合增援</span></> : null}
      </div> : null}
      {battle.units.filter(u => alive(u) || (cue?.target === u.id && ['strike', 'damage', 'down'].includes(cue.kind))).map(u => <Token key={`${battle.mission}:${u.id}`} unit={u} selected={u.id === selected} target={u.id === target} battle={battle} cue={cue} onSelect={onCell} candidate={intent !== 'move' && unit && available(battle, unit) && targetLegal(battle, unit, u, mode) ? healing ? 'heal-candidate' : 'attack-candidate' : ''} />)}
      <CombatEffects battle={battle} cue={cue} />
    </div>
    </div>
    {controlsVisible && unit && available(battle, unit) && !locked && (commandsOpen || target) ? <ActionPopover battle={battle} unit={unit} target={battle.units.find(u => u.id === target && alive(u))} mode={mode} viewport={viewport} choose={onIntent} dismiss={onDismissCommands} clearTarget={onClearTarget} act={onAction} /> : null}
  </div>;
}
