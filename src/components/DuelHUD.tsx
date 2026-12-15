import type { ComponentProps, CSSProperties } from 'react';
import { actorArt, equipmentLabel } from '../game/actor-art';
import { combatStyle } from '../game/combat-style';
import { cinematicEase, saturate } from '../game/motion';
import type { PlaybackCue } from '../game/playback';
import type { Battle, Point, Unit } from '../game/types';
import { Portrait } from './Portrait';
import { ImpactText } from './CombatAnimation';
import { PlaybackControls } from './PlaybackControls';
import './duel-motion.css';

export type DuelControls = ComponentProps<typeof PlaybackControls>;
type Props = DuelControls & { battle: Battle; cue: PlaybackCue; paused: boolean; reduced: boolean; result?: Point };

export function DuelHUD(props: Props) {
  const { battle, cue } = props;
  if (!cue.duel) return null;
  const { left, right } = cue.duel;
  const signature = !props.reduced && combatStyle(cue);
  const duelUnits = (left === right ? [left] : [left, right]).map(id => battle.units.find(u => u.id === id));
  return <div className={`duel-overlay ${props.paused ? 'is-paused' : ''} ${cue.kind}`} aria-label="近景交战演出">
        <div className="duel-letterbox top" /><div className="duel-letterbox bottom" />
        <strong className={`duel-art-title ${signature ? 'after-banner' : ''}`}
          style={signature ? { '--title-opacity': cinematicEase((cue.progress / cue.impact - .73) / .24) } as CSSProperties : undefined}>{cue.kind === 'camera-in' ? '交战开始' : cue.kind === 'camera-out' ? '交战结束' : cue.label}</strong>
        {!props.reduced && <TechniqueBanner cue={cue}/>}
        <div className="duel-controls"><PlaybackControls {...props}/></div>
        <div className={`duel-combatants ${duelUnits.length===1?'single':''}`}>{duelUnits.map((u, i) => u ? <DuelCard cue={cue} reduced={props.reduced} unit={u} key={`${u.id}:${i}`} right={i === 1} active={cue.actor === u.id && ['strike','heal'].includes(cue.kind)} /> : null)}</div>
        {['strike', 'heal', 'damage'].includes(cue.kind) && cue.progress >= cue.impact &&
          <DuelResult key={cue.id} cue={cue} reduced={props.reduced} point={props.result}/>}

      </div>;
}

function TechniqueBanner({ cue }: { cue: PlaybackCue }) {
  if (cue.secondary || !['strike', 'heal'].includes(cue.kind) || !cue.mode || cue.mode === 'attack') return null;
  const style = combatStyle(cue);
  const t = cue.progress / cue.impact;
  if (t >= .91) return null;
  const actor = cue.before.units.find(u => u.id === cue.actor);
  if (!actor) return null;
  const show = cinematicEase(t / .22) * (1 - cinematicEase((t - .63) / .28));
  const right = cue.duel?.right === actor.id && cue.duel.left !== actor.id;
  return <div className={`technique-banner ${right ? 'right' : ''} ${actor.side}`} aria-hidden="true"
    style={{ '--aura': style?.ink, '--accent': style?.edge, opacity: show, transform: `translateX(${(right ? 1 : -1) * (1 - show) * 65}%)` } as CSSProperties}>
    <Portrait id={actorArt(actor)} variant="dialogue" />
    <div><small>{actor.name} · {cue.mode === 'art' ? '职业战技' : '专属战技'}</small><strong>{cue.label.split(' · ').at(-1)}</strong></div>
  </div>;
}

function DuelResult({ cue, reduced, point }: { cue: PlaybackCue; reduced: boolean; point?: Point }) {
  const t = saturate((cue.progress - cue.impact) / (1 - cue.impact));
  const lift = reduced ? 0 : 12 * (1 - (1 - t) ** 3);
  const scale = reduced ? 1 : 1 + (cue.critical ? .15 : .09) * (1 - cinematicEase(t / .42));
  return <div data-result-unit={cue.target ?? cue.actor} role="status"
    className={`duel-damage ${cue.kind === 'heal' ? 'heal' : ''} ${cue.critical ? 'critical' : ''} ${cue.hit === false ? 'evaded' : ''}`}
    style={{ left:point?.x, top:point?.y, visibility:point ? 'visible' : undefined, transform: `translate(-50%,calc(-100% - ${lift}px)) scale(${scale})`, opacity: reduced ? 1 : 1 - cinematicEase((t - .74) / .26) }}>
    <ImpactText cue={cue}/>
  </div>;
}

function DuelCard({ unit: u, right, active, cue, reduced }: {
  unit: Unit; right: boolean; active: boolean; cue: PlaybackCue; reduced: boolean;
}) {
  const impacted = cue.target === u.id && cue.progress >= cue.impact && ['heal', 'strike'].includes(cue.kind);
  const previous = impacted ? cue.before.units.find(unit => unit.id === u.id)?.hp ?? u.hp : u.hp;
  const t = impacted ? saturate((cue.progress - cue.impact) / (1 - cue.impact)) : 0;
  const delay = reduced ? 0 : 1 - cinematicEase((t - .13) / .57);
  const lost = Math.max(0, previous - u.hp);
  const gain = Math.max(0, u.hp - previous);
  const width = (v: number) => `${saturate(v / u.maxHp) * 100}%`;
  return <div className={`duel-card ${right ? 'right' : 'left'} ${u.side} ${active ? 'active' : ''}`}>
    <Portrait id={actorArt(u)} face />
    <div>
      <strong>{u.name}</strong><span>{equipmentLabel(u)}</span>
      <div className="duel-hp-label">HP <b>{u.hp}<small> / {u.maxHp}</small></b>{u.shield ? <em>盾 {u.shield}</em> : null}</div>
      <div className="duel-hp-track">
        <i style={{ width: width(u.hp) }}/>
        {lost + gain > 0 && delay > 0 && <b style={{ left: width(Math.min(u.hp, previous)),
          width: width(lost * delay + gain), opacity: gain ? delay : 1, background: gain ? '#edffbf' : '#ffce72' }}/>}
      </div>
    </div>
  </div>;
}
