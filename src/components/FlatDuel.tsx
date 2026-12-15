import { useLayoutEffect, useRef, useState } from 'react';
import { AnimatedUnitArt } from './CombatAnimation';
import { DuelHUD, type DuelControls } from './DuelHUD';
import { groundRow, groundUrl, horizonUrl, stageActor } from '../game/duel-stage';
import { actionLayout, hasActionEffect } from '../game/action-effects';
import { animationUrl, EFFECT_FRAMES } from '../game/animation-assets';
import { combatStyle } from '../game/combat-style';
import { cinematicEase, shotWeight } from '../game/motion';
import type { PlaybackCue } from '../game/playback';
import type { Battle } from '../game/types';
import { paintAction } from '../scene/action-ink';
import './flat-duel.css';

interface Props extends DuelControls {
  cue: PlaybackCue;
  battle: Battle;
  paused: boolean;
}

export function FlatDuel(props: Props) {
  const { battle, cue } = props;
  const root = useRef<HTMLDivElement>(null);
  const ink = useRef<HTMLCanvasElement>(null);
  const [view, setView] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const node = root.current!;
    const measure = () => setView({ width: node.clientWidth, height: node.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    measure();
    return () => observer.disconnect();
  }, []);
  const { width, height } = view;
  const actors = battle.units.filter(u => u.id === cue.duel?.left || u.id === cue.duel?.right)
    .map(unit => ({ unit, ...stageActor(unit, cue, width, height) }));
  const attacker = actors.find(a => a.unit.id === cue.actor);
  const defender = actors.find(a => a.unit.id === cue.target);
  const fx = width && height && hasActionEffect(cue) && attacker && defender
    ? actionLayout(cue, attacker.anchor, defender.anchor, false) : undefined;
  useLayoutEffect(() => {
    const canvas = ink.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !width || !height) return;
    const ratio = Math.min(devicePixelRatio, 1.5);
    const w = Math.round(width * ratio), h = Math.round(height * ratio);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (fx) paintAction(ctx, fx);
  }, [fx, width, height]);
  const sprite = fx?.sprite;
  const asset = cue.effect && EFFECT_FRAMES[cue.effect];
  const focus = shotWeight(cue), style = combatStyle(cue);
  // Sample actual earlier poses on the playback clock. Skips, pauses and
  // speed changes never leave a trailing silhouette in the next action.
  const trail = attacker && fx && cue.kind === 'strike' && style?.rhythm === 'rush'
    ? [100, 52].map((ms, i) => {
      const progress = cue.progress - ms / cue.duration;
      const past = { ...cue, progress };
      const point = stageActor(attacker.unit, past, width, height);
      const opacity = (.13 + .1 * i) * cinematicEase((cue.progress - fx.release) / .09)
        * (1 - cinematicEase(fx.age / .23));
      return opacity > 0 && <div className="duel-body duel-trail" key={ms} aria-hidden="true"
        style={{ left:point.x, top:point.y, width:point.size / 1.25, height:point.size / 1.25,
          opacity, color:style.edge }}>
        <AnimatedUnitArt unit={attacker.unit} cue={past} facing={point.side}/>
      </div>;
    }) : null;
  const pressure = style && cue.kind === 'strike' ? Math.sin(Math.PI * cue.progress) ** 2 : 0;
  const result = defender && {
    x: defender.x - defender.side * defender.size * (style?.motif === 'thunder' ? .6 : .23),
    y: Math.max(152, defender.y - defender.size * 1.04),
  };
  return <div className="flat-duel cinematic" ref={root} data-motif={style?.motif}
    style={{ opacity: cinematicEase(focus * 2), clipPath: `inset(${(1 - focus) * 47}% 0)` }}>
    <div className="duel-vista" style={{ backgroundImage: `url(${horizonUrl(battle.mission)})`,
      transform: `scale(${1.06 - focus * .06})` }} />
    <div className="duel-ground" style={{ backgroundImage: `url(${groundUrl})`,
      backgroundPosition: `center ${groundRow(battle.mission) * 100 / 3}%` }} />
    <div className="duel-shade" style={{ opacity: .17 + pressure * .34 }} />
    {trail}
    {actors.map(a => <div key={a.unit.id} className="duel-player" data-actor={a.unit.id}
      style={{ left:a.x, top:a.feet, opacity:a.opacity, zIndex: a === attacker ? 3 : 2 }}>
      <div className="duel-shadow" style={{ width:a.size * .77, height:a.size * .105,
        opacity: .76 - (a.feet - a.y) / Math.max(1, a.size) * 2 }} />
      <div className="duel-body" style={{ width:a.size / 1.25, height:a.size / 1.25,
        top:a.y - a.feet, filter: a.flash ? `brightness(${1 + a.flash})` : undefined }}>
        <AnimatedUnitArt unit={a.unit} cue={cue} facing={a.side} />
      </div>
    </div>)}
    <canvas ref={ink} className="duel-ink" aria-hidden="true" />
    {sprite?.visible && asset && <span className="duel-hit-art" data-effect={cue.effect} data-frame={sprite.frame}
      style={{ left:sprite.point.x, top:sprite.point.y, opacity:sprite.opacity, width:sprite.size, height:sprite.size,
        transform:`translate(-50%,-50%) scaleX(${sprite.side}) rotate(${sprite.angle}rad)`,
        backgroundImage:`url(${animationUrl(asset.sheet)})`,
        backgroundPosition:`${sprite.frame * 20}% ${asset.row * 20}%` }} />}
    <DuelHUD {...props} reduced={false} result={result} />
  </div>;
}
