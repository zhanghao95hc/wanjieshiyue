import { OrderPins, type PredictedOrder } from './Recon';
import { principal } from '../game/actor-art';
import { EliteBadge } from './EliteState';
import { FieldGuide, MapPieces, useFieldGuide } from './FieldGuide';
import { beaconTideRows } from '../game/expedition';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ShieldAlert } from 'lucide-react';
import { COLS, ROWS, TERRAIN_LABEL, terrainAt } from '../game/data';
import { isAid } from '../game/career-arts';
import { alive, at, available, key, targetLegal, threatCells, pulseTurn, reinforcementTurn } from '../game/battle';
import type { Battle, BattleAction, BattleIntent, MissionId, Mode, Point, Unit } from '../game/types';
import { AnimatedUnitArt, CombatEffects } from './CombatAnimation';
import { FlatActionInk } from './ActionInk';
import { movingPoint } from '../game/playback';
import { actorAdvance, cinematicEase, reaction, saturate, shotWeight } from '../game/motion';
import { CELL_METRES } from '../game/director';
import type { PlaybackCue } from '../game/playback';
import { BATTLEFIELDS, cellStyle, gridStyle, tokenStyle } from '../game/battlefield';
import { actionRange, displayedRanges } from '../game/ranges';
import { ActionPopover } from './ActionPopover';
import { FlatDuel } from './FlatDuel';
import type { DuelControls } from './DuelHUD';
import { groundUrl, horizonUrl } from '../game/duel-stage';
import { BoardBackdrop } from './BoardBackdrop';

// Cell centres are foot positions. The tallest atlas pose rises 147 map pixels,
// plus 31 pixels for an outward dodge. Reserve space outside the grid,
// leaving the painting, cell buttons, overlays and actors on one shared plane.
export function flatBoardLayout(mission: MissionId, zoom: number) {
  const map = BATTLEFIELDS[mission], half = map.cellSize / 2;
  const headroom = map.tokenSize * 1.94, reach = map.tokenSize * 1.68;
  const left = Math.max(0, reach - map.columns[0] - half);
  const right = Math.max(0, reach - (map.width - map.columns.at(-1)!) - half);
  const top = Math.max(0, headroom - map.rows[0] - half);
  const width = map.width + left + right, height = map.height + top;
  return {
    bounds: { width, height, left, top },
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

// Keep the original stage as the clipping window. Both characters share one
// transform, even when the attacker changes sides on a counter or falls.
export function flatShot(battle: Battle, cue: PlaybackCue, bounds: ReturnType<typeof flatBoardLayout>['bounds']) {
  if (!cue.duel) return {};
  const { left, right } = cue.duel;
  const a = battle.units.find(u => u.id === left), b = battle.units.find(u => u.id === right);
  if (!a || !b) return {};
  const map = BATTLEFIELDS[battle.mission];
  const x = map.columns[0] + (a.x + b.x + 1) * map.cellSize / 2;
  const y = map.rows[0] + (a.y + b.y + 1) * map.cellSize / 2 - map.tokenSize * .66;
  const maxScale = 1.82 - Math.max(0, Math.abs(a.y - b.y) - 1) * .14;
  // Solve the pivot at full zoom and hold it through both camera ramps.
  // Clamp to the stage edge so the outermost cells retain their margins.
  const pivot = (position: number, inset: number, size: number) =>
    Math.max(0, Math.min(size, ((position + inset) * maxScale - size / 2) / (maxScale - 1))) - inset;
  const ox = pivot(x, bounds.left, bounds.width), oy = pivot(y, bounds.top, bounds.height);
  return { transform: `scale(${1 + (maxScale - 1) * shotWeight(cue)})`,
    transformOrigin: `${ox / map.width * 100}% ${oy / map.height * 100}%` };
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
  return other ? Math.sign(other.x - unit.x || other.y - unit.y) || standby : standby;
}

function artMotion(unit: Unit, cue: PlaybackCue | null, reduced: boolean, other?: Unit): React.CSSProperties {
  if (!cue) return {};
  const target = cue.target === unit.id;
  const down = target && cue.kind === 'down';
  const style: React.CSSProperties & Record<string, string | number> = {};
  if (down) style.opacity = 1 - cinematicEase((cue.progress - .53) / .46);
  if (target && cue.kind === 'spawn') style.opacity = cinematicEase((cue.progress - cue.impact) / .4);
  if (reduced) return style;
  const map = BATTLEFIELDS[cue.before.mission];
  // Measure against the fixed token wrapper, independent of sprite canvas size.
  const perMetre = map.cellSize / CELL_METRES / map.tokenSize * 100;
  const dx = other ? other.x - unit.x : 0, dy = other ? other.y - unit.y : 0;
  const impact = target && (cue.kind === 'strike' || cue.kind === 'damage');
  const response = impact ? reaction(cue) : null;
  const offset = response ? -response.offset : cue.actor === unit.id ? actorAdvance(cue) : 0;
  const displacement = perMetre * offset / Math.max(1, Math.hypot(dx, dy));
  // A same-column exchange needs a little lateral breathing room. Keep the
  // staging direction fixed across counters, the fall and both camera steps.
  const split = cue.duel && !dx && dy ? -Math.sign(dy) * shotWeight(cue) * 23 : 0;
  const fall = down && unit.portrait !== 'wagon' ? cinematicEase(cue.progress / .6) * 7 : 0;
  const dodge = response && cue.hit === false && !dy ? response.offset * 14 : 0;
  if (offset || split || fall) style['--flat-motion'] = `${dx * displacement + split}% ${dy * displacement + fall - dodge}%`;
  if (response && cue.hit !== false && cue.progress >= cue.impact)
    style['--flat-hit'] = 1 + (cue.critical ? .48 : .29) * (1 - cinematicEase(response.t / .38));
  return style;
}

function HealthBar({ unit, cue, reduced }: { unit: Unit; cue: PlaybackCue | null; reduced: boolean }) {
  const impacted = cue && cue.target === unit.id && cue.hit !== false && cue.progress >= cue.impact &&
    ['strike', 'damage', 'heal'].includes(cue.kind);
  const from = impacted ? cue.before.units.find(u => u.id === unit.id)?.hp ?? unit.hp : unit.hp;
  const to = impacted ? cue.after.units.find(u => u.id === unit.id)?.hp ?? unit.hp : unit.hp;
  const lost = from > to;
  const t = impacted ? saturate((cue.progress - cue.impact) / Math.max(.01, 1 - cue.impact)) : 0;
  const retire = reduced ? 0 : cinematicEase((t - .16) / .6);
  const percent = (n: number) => `${saturate(n / unit.maxHp) * 100}%`;
  return <span className="mini-hp" aria-hidden="true">
    <i style={{ width: percent(to), background: to < unit.maxHp * .3 ? '#e1a070' : undefined }}/>
    {from !== to && retire < 1 && <span className={lost ? 'hp-lost' : 'hp-gained'} style={{
      left: percent(Math.min(from, to)), width: percent(Math.abs(to - from) * (lost ? 1 - retire : 1)),
      opacity: reduced ? .55 : 1 - retire,
    }}/>}
  </span>;
}

const Token = memo(function Token({ unit, selected, target, battle, onSelect, candidate, cue, reduced }: { unit: Unit; selected: boolean; target: boolean; battle: Battle; onSelect: (point: Point) => void; candidate: '' | 'attack-candidate' | 'heal-candidate'; cue: PlaybackCue | null; reduced: boolean }) {
  const moving = cue?.actor === unit.id && cue.kind === 'move';
  const travel = moving && !reduced ? { ...cue, progress: .9 * cinematicEase(cue.progress / .9) } : cue;
  const position = moving && travel ? movingPoint(travel) ?? unit : unit;
  const pair = cue?.duel;
  const counterpart = pair && (pair.left === unit.id || pair.right === unit.id)
    ? pair.left === unit.id ? pair.right : pair.left
    : cue?.actor === unit.id ? cue?.target : cue?.target === unit.id ? cue.actor : undefined;
  const other = counterpart ? battle.units.find(u => u.id === counterpart) : undefined;
  const facing = motionFacing(unit, travel, other);
  const struck = cue?.target === unit.id && ['strike', 'damage'].includes(cue.kind) &&
    (cue.hit === false ? reaction(cue).offset > 0 : cue.progress >= cue.impact);
  const down = cue?.target === unit.id && cue.kind === 'down';
  const active = cue?.actor === unit.id || cue?.target === unit.id || pair?.left === unit.id || pair?.right === unit.id;
  return <div className={`unit-token ${unit.side} ${unit.acted ? 'spent' : ''} ${selected ? 'selected' : ''} ${target ? 'targeted' : ''} ${candidate} ${active ? 'performing' : ''} ${struck ? cue?.hit === false ? 'dodging' : 'struck' : ''} ${down ? 'retreating' : ''}`}
    style={{ ...tokenStyle(battle.mission, position), zIndex: (active ? 60 : 20) + Math.round(position.y), ...artMotion(unit, cue, reduced, other) }}
    data-unit={unit.id} data-principal={principal(unit)}
    data-facing={active && other && other !== unit ? facing : undefined}
    data-stacked={pair && other && other.x === unit.x && other.y === unit.y + 1
      ? unit.x >= COLS - 3 ? 'right' : 'left' : undefined}>
    <span className="unit-motion"><span className="unit-ring" /><AnimatedUnitArt unit={unit} cue={cue} facing={facing} reduced={reduced}/></span>
    <button className="token-select" tabIndex={-1} style={{ left: `${(1 - BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize) * 50}%`, top: `${(.78 - BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize / 2) * 100}%`, width: `${BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize * 100}%`, height: `${BATTLEFIELDS[battle.mission].cellSize / BATTLEFIELDS[battle.mission].tokenSize * 100}%`, right: 'auto', bottom: 'auto' }} aria-label={`选择${unit.name}`} onClick={() => onSelect({ x: unit.x, y: unit.y })} disabled={!!cue} />
    <span className="unit-name">{unit.name}</span>
    <EliteBadge battle={battle} unit={unit}/>
    <HealthBar unit={unit} cue={cue} reduced={reduced}/>
    <span className="unit-status">{unit.disarm ? <b>缴</b> : null}{unit.root ? <b>定</b> : null}{unit.burn ? <b>灼</b> : null}{unit.armorBreak ? <b>破</b> : null}{unit.shield ? <b className="shield-status">盾{unit.shield}</b> : null}</span>
  </div>;
});
interface Props { order?:PredictedOrder; locate?:number; battle: Battle; selected: string | null; target: string | null; mode: Mode; intent: BattleIntent; commandsOpen: boolean; controlsVisible: boolean; locked: boolean; threat: boolean; grid: boolean; onCell: (p: Point) => void; onHover: (p: Point) => void; zoom: number; cue: PlaybackCue | null; onIntent: (intent: BattleIntent) => void; onDismissCommands: () => void; onClearTarget: () => void; onAction: (action: BattleAction) => void }
export function Board({ fast, onFast, onPause, onSkip, battle, order, locate, selected, target, mode, intent, commandsOpen, controlsVisible, locked, threat, grid, onCell, onHover, zoom, cue, paused = false, reduced = false, onIntent, onDismissCommands, onClearTarget, onAction }: Props & Partial<DuelControls> & { paused?: boolean; reduced?: boolean }) {
  const viewport = useRef<HTMLDivElement>(null);
  const [focusCell, setFocusCell] = useState('0,0');
  const [fits, setFits] = useState(false);
  useEffect(() => {
    const root = viewport.current, stage = root?.querySelector<HTMLElement>('.flat-stage');
    if (!root || !stage) return;
    const measure = () => {
      const space = (root.clientWidth - stage.offsetWidth) / 2;
      root.style.setProperty('--wing-space', `${Math.floor(space)}px`);
      root.dataset.room = String(space >= 248);
      setFits(root.clientWidth >= 820 && root.clientHeight >= 350 &&
        stage.offsetWidth <= root.clientWidth + 1 && stage.offsetHeight <= root.clientHeight + 1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(root); observer.observe(stage); measure();
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const root = viewport.current, id = cue?.kind === 'move' ? cue.actor : cue?.target ?? cue?.actor ?? selected;
    if(!id)return;
    const token = root?.querySelector<HTMLElement>(`[data-unit="${id}"]`);
    if (!root || !token) return;
    const a = token.getBoundingClientRect(), r = root.getBoundingClientRect();
    const pair = cue?.duel;
    const partner = pair && pair.left !== pair.right ? root.querySelector<HTMLElement>(
      `[data-unit="${pair.left === id ? pair.right : pair.left}"]`,
    )?.getBoundingClientRect() : undefined;
    const box = partner ?? a;
    // Keep both combatants in view when possible, and prefer the result if an
    // entire long-range exchange will not fit on a zoomed phone.
    const l = Math.min(a.left, box.left), t = Math.min(a.top, box.top);
    const w = Math.max(a.right, box.right) - l, h = Math.max(a.bottom, box.bottom) - t;
    const margin = cue?.target === id ? Math.max(120, a.width * 2.35) : Math.max(28, a.width);
    if (l < r.left + margin || l + w > r.right - margin || t < r.top + margin + 12 || t + h > r.bottom - 30) {
      const x = w + 2 * margin < r.width ? l + w / 2 : a.left + a.width / 2;
      const y = h + margin + 42 < r.height ? t + h / 2 : a.top + a.height / 2;
      root.scrollBy({ left: x - r.left - r.width / 2, top: y - r.top - r.height / 2 - a.height * .4 });
    }
  }, [locate,selected,zoom, cue?.id, cue?.kind === 'move' ? Math.floor(cue.progress * 10) : 0]);
  const guide = useFieldGuide(battle);
  const tides = beaconTideRows(battle);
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
      aria-label={`${String.fromCharCode(65 + x)}${y + 1} ${guide.captions.get(k) ?? ''}${tides.includes(p.y) && (p.x===6 || p.x===7) ? ' 本轮涨潮' : ''} ${occupant ? `${occupant.name} ${occupant.hp}/${occupant.maxHp}生命` : TERRAIN_LABEL[terrain]}${move.has(k) ? ' 可移动' : inRange ? healing ? ' 援护范围' : ' 攻击范围' : ''}${danger.has(k) ? ' 敌方威胁' : ''}`}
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
  const shot = fits && !reduced && zoom <= 1 && cue?.duel ? flatShot(battle, cue, layout.bounds) : null;
  const focus = cue?.duel && !reduced ? shotWeight(cue) : 0;
  const boardStyle: React.CSSProperties & { '--shot-focus': number } = { ...layout.board, ...shot, '--shot-focus': focus };
  const theatre = cue?.duel && !reduced && onFast && onPause && onSkip;
  return <>
    {theatre && <FlatDuel cue={cue} battle={battle} paused={paused} fast={!!fast}
      onPause={onPause} onFast={onFast} onSkip={onSkip} />}
    {!reduced && <><link rel="preload" as="image" href={groundUrl}/><link rel="preload" as="image" href={horizonUrl(battle.mission)}/></>}
    <div ref={viewport} data-paused={paused} data-reduced={reduced} className={`map-scroll flat-viewport${zoom > 1 ? ' zoomed' : ''}`}>
    <div className="flat-stage" style={layout.stage}>
    <div className="battle-board" data-mission={battle.mission} data-playing={!!cue} data-duel={!!cue?.duel} data-action-kind={cue?.kind} data-progress={cue?.progress.toFixed(3)} style={boardStyle}>
      <BoardBackdrop mission={battle.mission} />
      {order && !cue && <OrderPins order={order} mission={battle.mission}/> }
      <div className="map-grid board-grid" style={gridStyle(battle.mission)}>{cells}</div>
      <MapPieces guide={guide} mission={battle.mission} />
      {battle.mission === 'testimony' && !battle.reinforcements && <div className="objective-markers" aria-hidden="true"><span className="reinforcement-mark" style={cellStyle(battle.mission, { x: 12, y: 3 })}>东门 · 第3回合来援</span></div>}
      {battle.mission === 'bridge' ? <div className="objective-markers" aria-hidden="true">
        <div className="exit-zone" style={cellStyle(battle.mission, { x: 12, y: 4 }, 2, 2)}><ArrowRight /><span>东岸撤离</span></div>
        {!battle.reinforcements && (battle.tactics?.warned || battle.turn >= reinforcementTurn(battle) - 1 || battle.tactics?.preparations.includes('scout')) ? <><span className="reinforcement-mark top" style={cellStyle(battle.mission, { x: 13, y: 1 })}><ShieldAlert />第{reinforcementTurn(battle)}回合增援</span><span className="reinforcement-mark bottom" style={cellStyle(battle.mission, { x: 11, y: 8 })}><ShieldAlert />第{reinforcementTurn(battle)}回合增援</span></> : null}
      </div> : null}
      {battle.units.filter(u => alive(u) || (cue?.target === u.id && ['strike', 'damage', 'down'].includes(cue.kind))).map(u => <Token key={`${battle.mission}:${u.id}`} unit={u} selected={u.id === selected} target={u.id === target} battle={battle} cue={cue} reduced={reduced} onSelect={onCell} candidate={intent !== 'move' && unit && available(battle, unit) && targetLegal(battle, unit, u, mode) ? healing ? 'heal-candidate' : 'attack-candidate' : ''} />)}
      <FlatActionInk battle={battle} cue={theatre ? null : cue} reduced={reduced}/>
      <CombatEffects battle={battle} cue={theatre ? null : cue} reduced={reduced} />
    </div>
    </div>
    {!locked && !cue && zoom <= 1 && <FieldGuide battle={battle} unit={unit} guide={guide} />}
    {controlsVisible && unit && available(battle, unit) && !locked && (commandsOpen || target) ? <ActionPopover battle={battle} unit={unit} target={battle.units.find(u => u.id === target && alive(u))} mode={mode} viewport={viewport} choose={onIntent} dismiss={onDismissCommands} clearTarget={onClearTarget} act={onAction} /> : null}
  </div></>;
}
