import { combatStyle } from '../game/combat-style';
import { DuelHUD } from './DuelHUD';
import { OrderPins } from './Recon';
import { EliteBadge } from './EliteState';
import { worldPoint } from '../game/director';
import { principal } from '../game/actor-art';
import { FieldGuide, MapPieces, useFieldGuide } from './FieldGuide';
import { beaconTideRows } from '../game/expedition';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import { Camera, ChevronDown, Eye, Focus, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { Board } from './Board';
import { ActionPopover } from './ActionPopover';
import { BattleScene } from '../scene/BattleScene';
import type { CameraMode, SceneState } from '../scene/BattleScene';
import { alive, at, available, key, targetLegal, threatCells } from '../game/battle';
import { displayedRanges, actionRange } from '../game/ranges';
import { TERRAIN_LABEL, terrainAt } from '../game/data';
import { isAid } from '../game/career-arts';
import { ImpactText } from './CombatAnimation';
import { movementRoute } from '../game/playback';
import type { Point } from '../game/types';

type Props = ComponentProps<typeof Board> & { paused: boolean; reduced: boolean; fast: boolean; onFast: () => void; onPause: () => void; onSkip: () => void; onReady: (ready: boolean) => void };
const corners = [{ x: -.48, y: -.48 }, { x: .48, y: -.48 }, { x: .48, y: .48 }, { x: -.48, y: .48 }];
export function SpatialBoard(props: Props) {
  const { battle, selected, target, intent, locked, cue, onCell, onHover } = props;
  const viewport = useRef<HTMLDivElement>(null), host = useRef<HTMLDivElement>(null), engine = useRef<BattleScene | null>(null);
  const [failure, setFailure] = useState(false), [ready, setReady] = useState(false);
  const [mode, setMode] = useState<CameraMode>('tactical'), [yaw, setYaw] = useState(.2), [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, z: 0 }), [focusCell, setFocusCell] = useState('0,0');
  const [hovered, setHovered] = useState<Point | null>(null);
  const guide = useFieldGuide(battle);
  const tides = beaconTideRows(battle);
  const unit = battle.units.find(u => u.id === selected);
  const lastLocate=useRef(props.locate);
  useEffect(()=>{
    if(lastLocate.current===props.locate)return;
    lastLocate.current=props.locate;
    if(unit && mode!=='follow') setPan(worldPoint(unit));
  },[props.locate,unit,mode]);
  const ranges = useMemo(() => displayedRanges(battle, locked ? undefined : unit, intent), [battle, unit, intent, locked]);
  const danger = useMemo(() => {
    const cells = props.threat ? threatCells(battle) : new Set<string>();
    if (unit?.side === 'enemy' && alive(unit)) actionRange(battle, unit, 'attack', true).forEach(k => cells.add(k));
    return cells;
  }, [battle, unit, props.threat]);
  const healing = !!(unit && intent !== 'move' && isAid(unit,intent));
  const route = useMemo(() => unit && hovered && intent === 'move' && ranges.move.has(key(hovered)) && !at(battle, hovered) ? movementRoute(battle, unit, unit, hovered) : [], [battle, unit, hovered, intent, ranges.move]);
  const sceneState: SceneState = { battle, cue, selected, target, ...ranges, danger, healing, route, grid: props.grid, mode, yaw, zoom: zoom * props.zoom, pan, paused: props.paused, reduced: props.reduced };
  const latest = useRef(sceneState); latest.current = sceneState;
  const callbacks = useRef({ onCell, onHover }); callbacks.current = { onCell, onHover };
  const cinematic = !!cue?.duel;
  const mission = battle.mission;
  useEffect(() => { props.onReady(failure || ready); }, [failure, ready, props.onReady]);
  useEffect(() => {
    const el = host.current; if (!el || failure) return;
    setReady(false); props.onReady(false);
    let scene: BattleScene;
    try { scene = new BattleScene(el); engine.current = scene; } catch { setFailure(true); return; }
    let disposed = false, frame = 0, lastEvent = 0;
    let gridProjection = '';
    const resize = () => { gridProjection = ''; scene.resize(el.clientWidth, el.clientHeight); };
    resize(); const observer = new ResizeObserver(resize); observer.observe(el);
    const tick = (now: number) => {
      if (disposed) return;
      try {
        const s = latest.current; scene.render(s, now);
        // The 140 clickable polygons only change when the camera, viewport or duel state changes.
        const projection = [s.cue?.duel ? 1 : 0, ...scene.camera.matrixWorld.elements, ...scene.camera.projectionMatrix.elements].map(n => n.toFixed(6)).join(',');
        if (projection !== gridProjection) {
          gridProjection = projection;
          // Keep side illustrations outside the actual footprint, even after a camera turn.
          const extent = [-.5, 13.5].flatMap(x => [-.5, 9.5].map(y => scene.project({ x, y }).x));
          const space = Math.min(...extent, el.clientWidth - Math.max(...extent));
          if (viewport.current) {
            viewport.current.style.setProperty('--wing-space', `${Math.floor(space)}px`);
            viewport.current.dataset.room = String(space >= 240);
          }
          for (const button of el.querySelectorAll<HTMLElement>('[data-cell]')) {
            const [x, y] = button.dataset.cell!.split(',').map(Number);
            const ps = corners.map(c => scene.project({ x: x + c.x, y: y + c.y }));
            const left = Math.min(...ps.map(p => p.x)), top = Math.min(...ps.map(p => p.y));
            const w = Math.max(...ps.map(p => p.x)) - left, h = Math.max(...ps.map(p => p.y)) - top;
            button.style.cssText = `left:${left}px;top:${top}px;width:${w}px;height:${h}px;clip-path:polygon(${ps.map(p => `${(p.x - left) / w * 100}% ${(p.y - top) / h * 100}%`).join(',')});`;
            button.hidden = !!s.cue?.duel || !ps.every(p => p.visible);
          }
        }
        for (const anchor of el.querySelectorAll<HTMLElement>('[data-unit]')) {
          const u = s.battle.units.find(u => u.id === anchor.dataset.unit); if (!u) continue;
          const p = scene.project(u), head = scene.projectHead(u), right = scene.project({ x: u.x + .35, y: u.y });
          const h = Math.max(15, p.y - head.y), w = Math.max(24, Math.abs(right.x - p.x) * 2);
          anchor.style.cssText = `left:${p.x - w / 2}px;top:${head.y}px;width:${w}px;height:${h}px;z-index:${Math.round(100 - scene.camera.position.distanceTo({ x: (u.x - 6.5) * 2, y: 0, z: (u.y - 4.5) * 2 } as never))};`;
          anchor.hidden = !!s.cue || !p.visible || !alive(u);
        }
        for (const result of el.querySelectorAll<HTMLElement>('[data-result-unit]')) {
          const u=s.battle.units.find(u=>u.id===result.dataset.resultUnit);
          if (u) {
            const p = scene.projectHead(u, 2.82);
            const shift = s.cue && combatStyle(s.cue)?.motif === 'thunder' ? el.clientWidth * .115 : 40;
            const offset = el.clientWidth > 900 && p.x !== el.clientWidth / 2 ? Math.sign(p.x - el.clientWidth / 2) * shift : 0;
            const edge = result.offsetWidth * .58 + 6;
            result.style.left = `${Math.max(edge, Math.min(el.clientWidth - edge, p.x + offset))}px`;
            result.style.top = `${Math.max(96 + result.offsetHeight, p.y - 6)}px`;
            result.style.visibility = 'visible';
          }
        }
        for (const marker of el.querySelectorAll<HTMLElement>('[data-world-marker]')) {
          const [x, y] = marker.dataset.worldMarker!.split(',').map(Number), p = scene.project({ x, y }, .25);
          if (marker.classList.contains('field-piece') || marker.classList.contains('field-pin')) {
            const edge = scene.project({ x: x + .5, y }, .25);
            const radius = Math.hypot(edge.x - p.x, edge.y - p.y);
            if (marker.dataset.compact !== String(radius < 24)) marker.dataset.compact = String(radius < 24);
            marker.style.setProperty('--cell-span', `${Math.max(30, Math.min(88, radius * 2))}px`);
          }
          marker.style.left = `${p.x}px`; marker.style.top = `${p.y}px`; marker.hidden = !!s.cue?.duel || !p.visible;
        }
        if (now - lastEvent > 100) { el.dispatchEvent(new Event('camera-change', { bubbles: true })); lastEvent = now; }
      } catch (error) { console.error('空间战场渲染失败', error); setFailure(true); return; }
      frame = requestAnimationFrame(tick);
    };
    void scene.preload(latest.current.battle).then(() => {
      if (!disposed) { setReady(true); props.onReady(true); frame = requestAnimationFrame(tick); }
    }).catch(() => { if (!disposed) setFailure(true); });
    const contextLost = (e: Event) => { e.preventDefault(); if (!disposed) setFailure(true); };
    scene.renderer.domElement.addEventListener('webglcontextlost', contextLost);
    return () => { disposed = true; cancelAnimationFrame(frame); observer.disconnect(); scene.renderer.domElement.removeEventListener('webglcontextlost', contextLost); scene.dispose(); engine.current = null; };
  }, [failure, mission]);

  useEffect(() => {
    const el = host.current; if (!el) return;
    const wheel = (e: WheelEvent) => { if (latest.current.cue || props.paused) return; e.preventDefault(); setZoom(v => Math.max(.7, Math.min(1.7, v - e.deltaY * .001))); };
    el.addEventListener('wheel', wheel, { passive: false }); return () => el.removeEventListener('wheel', wheel);
  }, [props.paused, failure]);
  const drag = useRef<{ x: number; y: number; id: number; moved: boolean; rotate: boolean } | null>(null);
  const reset = () => { setMode('tactical'); setYaw(.2); setZoom(1); setPan({ x: 0, z: 0 }); };
  if (failure) return <div className="spatial-fallback"><p role="status">空间画面暂不可用，已切换到平面战场。<button onClick={() => { setReady(false); setFailure(false); }}>重试空间画面</button></p><Board {...props} /></div>;
  return <div ref={viewport} className={`spatial-viewport map-scroll ${cinematic ? 'cinematic' : ''}`}>
    <div ref={host} className="battle-board spatial-board" data-mission={battle.mission} data-playing={!!cue} data-action-kind={cue?.kind} data-progress={cue?.progress.toFixed(3)} data-camera={mode} data-renderer="webgl" tabIndex={-1}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => {
        if (locked || props.paused) return;
        if (e.key === '[') { setYaw(v => v - Math.PI / 4); e.preventDefault(); }
        if (e.key === ']') { setYaw(v => v + Math.PI / 4); e.preventDefault(); }
      }}
      onPointerDown={e => {
        if (locked || props.paused || (e.target as HTMLElement).closest('.camera-controls')) return;
        drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false, rotate: e.button === 2 || e.altKey };
      }} onPointerMove={e => {
        const d = drag.current;
        if (d && d.id === e.pointerId) {
          const dx = e.clientX - d.x, dy = e.clientY - d.y;
          if (d.moved || Math.hypot(dx, dy) > 7) {
            d.moved = true;
            if (d.rotate) setYaw(v => v - dx * .008);
            else setPan(p => ({ x: Math.max(-10, Math.min(10, p.x - (dx * Math.cos(yaw) + dy * Math.sin(yaw)) * .035)), z: Math.max(-8, Math.min(8, p.z + (dx * Math.sin(yaw) - dy * Math.cos(yaw)) * .035)) }));
            d.x = e.clientX; d.y = e.clientY;
          }
        } else if (!locked) { const p = engine.current?.pick(e.clientX, e.clientY); if (p) { setHovered(old => old?.x === p.x && old.y === p.y ? old : p); callbacks.current.onHover(p); } }
      }} onPointerUp={e => { const d = drag.current; if (d?.moved) { e.preventDefault(); e.stopPropagation(); } setTimeout(() => { drag.current = null; }, 0); }} onPointerCancel={() => { drag.current = null; }}>
      <div className="world-cell-layer" aria-label="战场格子">{Array.from({ length: 140 }, (_, i) => {
        const p = { x: i % 14, y: Math.floor(i / 14) }, k = key(p), occupant = at(battle, p), t = terrainAt(battle.mission, p.x, p.y);
        return <button key={k} className="world-cell" tabIndex={focusCell === k && !cinematic ? 0 : -1} disabled={locked || !ready || cinematic} data-cell={k} data-occupant={occupant?.id ?? ''}
          aria-label={`${String.fromCharCode(65 + p.x)}${p.y + 1} ${guide.captions.get(k) ?? ''}${tides.includes(p.y) && (p.x===6 || p.x===7) ? ' 本轮涨潮' : ''} ${occupant ? `${occupant.name} ${occupant.hp}/${occupant.maxHp}生命` : TERRAIN_LABEL[t]}${ranges.move.has(k) ? ' 可移动' : ranges.attack.has(k) ? healing ? ' 援护范围' : ' 攻击范围' : ''}${danger.has(k) ? ' 敌方威胁' : ''}`}
          onClick={e => { if (drag.current?.moved) { e.preventDefault(); return; } onCell(p); }} onFocus={() => { setFocusCell(k); onHover(p); }}
          onKeyDown={e => { const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!dir) return; e.preventDefault(); viewport.current?.querySelector<HTMLButtonElement>(`[data-cell="${Math.max(0, Math.min(13, p.x + dir[0]))},${Math.max(0, Math.min(9, p.y + dir[1]))}"]`)?.focus(); }} />;
      })}</div>
      {props.order && <OrderPins order={props.order} mission={battle.mission} spatial/>}
      <MapPieces guide={guide} mission={mission} spatial />
      <div className="world-unit-layer">{battle.units.filter(alive).map(u => <div className={`world-unit-anchor unit-token ${u.side} ${u.id === selected ? 'selected' : ''}`} data-unit={u.id} data-principal={principal(u)} key={u.id}>
        <button className="token-select" disabled={locked} tabIndex={-1} aria-label={`选择${u.name}`} onClick={() => onCell(u)} />
        <EliteBadge battle={battle} unit={u}/>
        <span className="world-name">{u.name}{u.acted ? ' · 已行动' : ''}</span><span className="world-hp"><i style={{ width: `${u.hp / u.maxHp * 100}%` }} /></span>
        {intent !== 'move' && unit && targetLegal(battle, unit, u, props.mode) ? <span className="world-target">{healing ? '援护' : '目标'}</span> : null}
        <span className="world-status">{u.disarm ? '缴械 ' : ''}{u.root ? '定身 ' : ''}{u.burn ? '灼烧 ' : ''}{u.armorBreak ? '破甲 ' : ''}{u.shield ? `盾${u.shield}` : ''}</span>
      </div>)}</div>
      {tides.length>0 && <div className="world-marker-layer" aria-hidden="true">{tides.map(y=><span key={y} data-world-marker={'6.5,'+y} className="world-marker tide">涨潮</span>)}</div>}
      {battle.mission === 'testimony' && !battle.reinforcements && <div className="world-marker-layer" aria-hidden="true"><span className="world-marker device" data-world-marker="12,3">东门 · 第3回合来援</span></div>}
      {battle.mission === 'bridge' ? <div className="world-marker-layer" aria-hidden="true">
        <span data-world-marker="12.5,4.5" className="world-marker exit">→ 东岸撤离 M5—N6</span>
      </div> : null}
      {!cinematic && cue && cue.progress>=cue.impact && ['strike','damage','heal','interact','spawn'].includes(cue.kind) ? <div className="world-marker-layer"><span key={cue.id} data-world-marker={`${(battle.units.find(u=>u.id===(cue.target??cue.actor))??cue.point??{x:7}).x},${(battle.units.find(u=>u.id===(cue.target??cue.actor))??cue.point??{y:5}).y}`} className={`world-marker world-feedback ${cue.kind}`} role="status">{cue.kind==='damage'?`−${cue.amount??0} · ${cue.label}`:(cue.kind==='strike' || cue.kind==='heal') ? <ImpactText cue={cue}/> : cue.label}</span></div> : null}
      {!cinematic ? <div className="camera-controls" aria-label="战场镜头">
        <span><Camera size={14} />视角</span>
        {(['tactical', 'overhead', 'follow'] as const).map((m, i) => <button key={m} aria-pressed={mode === m} disabled={!!cue} onClick={() => { setMode(m); if (m !== 'follow') setPan({ x: 0, z: 0 }); }}>{[<Focus size={14} />, <Eye size={14} />, <ChevronDown size={14} />][i]}{['战术', '俯瞰', '跟随'][i]}</button>)}
        <button aria-label="向左旋转镜头" disabled={!!cue} onClick={() => setYaw(v => v - Math.PI / 4)}><RotateCcw size={15} /></button>
        <button aria-label="向右旋转镜头" disabled={!!cue} onClick={() => setYaw(v => v + Math.PI / 4)}><RotateCw size={15} /></button>
        <button aria-label="拉远镜头" disabled={!!cue} onClick={() => setZoom(v => Math.max(.7, v - .15))}><Minus size={15} /></button>
        <button aria-label="拉近镜头" disabled={!!cue} onClick={() => setZoom(v => Math.min(1.7, v + .15))}><Plus size={15} /></button>
        <button disabled={!!cue} onClick={reset}>复位</button>
      </div> : null}
      {!ready ? <div className="scene-loading" role="status">正在展开空间战场…</div> : null}
      {!cinematic && !cue ? <span className="camera-hint">拖动平移 · 右键拖动旋转 · 滚轮缩放 · [ / ] 旋转</span> : null}
      {cinematic && cue ? <DuelHUD {...props} cue={cue} /> : null}
    </div>
    {ready && !locked && !cue && <FieldGuide battle={battle} unit={unit} guide={guide} />}
    {props.controlsVisible && unit && available(battle, unit) && !locked && ready && (props.commandsOpen || target) ? <ActionPopover battle={battle} unit={unit} target={battle.units.find(u => u.id === target && alive(u))} mode={props.mode} viewport={viewport} choose={props.onIntent} dismiss={props.onDismissCommands} clearTarget={props.onClearTarget} act={props.onAction} /> : null}
  </div>;
}
