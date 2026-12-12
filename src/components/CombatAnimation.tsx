import { actorArt } from '../game/actor-art';
import { effectFrame, saturate, usesProjectile } from '../game/motion';
import { impactLabel } from '../game/playback';
import { expeditionActor,expeditionPose } from '../game/animation-assets';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { ACTOR_ANCHORS, ACTOR_FRAME_SIZE, WAGON_ANCHOR, animationUrl, EFFECT_FRAMES } from '../game/animation-assets';
import { BATTLEFIELDS } from '../game/battlefield';
import type { PlaybackCue } from '../game/playback';
import type { Battle, Point, Unit } from '../game/types';
import { Portrait } from './Portrait';

const clamp = (n: number) => Math.max(0, Math.min(.999, n));
const loaded = new Map<string, Promise<void>>();
export function useAnimationAssets(battle: Battle | null) {
  const key = battle ? [...new Set([...battle.units.map(actorArt), ...(['bridge','testimony','foundry','beacon'].includes(battle.mission) ? ['bandit', 'archer'] : []), 'fx-impact', 'fx-support'])].sort().join('|') : '';
  const [state, setState] = useState<{ key: string; status: 'loading' | 'ready' | 'error' }>({ key: '', status: 'ready' });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    setState({ key, status: 'loading' });
    void Promise.all(key.split('|').map(id => {
      const url = animationUrl(id);
      if (!loaded.has(url)) {
        const promise = new Promise<void>((resolve, reject) => {
          const image = new Image(); image.onload = () => { void image.decode().then(resolve).catch(reject); }; image.onerror = () => reject(new Error('素材加载失败')); image.src = url;
        }).catch(error => { loaded.delete(url); throw error; });
        loaded.set(url, promise);
      }
      return loaded.get(url)!;
    })).then(() => { if (!cancelled) setState({ key, status: 'ready' }); }).catch(() => { if (!cancelled) setState({ key, status: 'error' }); });
    return () => { cancelled = true; };
  }, [key, attempt]);
  return { status: !key ? 'ready' : state.key === key ? state.status : 'loading', retry: () => retry(i => i + 1) };
}

export function AnimatedUnitArt({ unit, cue, facing }: { unit: Unit; cue: PlaybackCue | null; facing: number }) {
  const anchor = ACTOR_ANCHORS[unit.portrait], wagon = unit.portrait === 'wagon';
  const art = actorArt(unit);
  if(expeditionActor(art)){
    const frame=expeditionPose(unit.id,cue,art);
    const style:CSSProperties={width:'173.6%',height:'173.6%',left:'-36.8%',bottom:'4.6%',transform:`scaleX(${facing})`,backgroundImage:`url(${animationUrl(art)})`,backgroundSize:'400% 200%',backgroundPosition:`${frame%4/3*100}% ${Math.floor(frame/4)*100}%`};
    return <span className="animated-unit-art unit-art" style={style} data-frame={frame} data-sheet={art} aria-hidden="true"/>;
  }
  if (!anchor && !wagon) return <Portrait id={unit.portrait} className="unit-art" />;
  let frame = wagon ? 0 : 6;
  const actor = cue?.actor === unit.id, target = cue?.target === unit.id;
  if (cue && actor) {
    if (cue.kind === 'move' && cue.progress < .9) frame = Math.floor(cue.progress * cue.duration / 105) % 6;
    else if (cue.kind === 'strike') frame = (cue.mode === 'skill' || cue.mode === 'art' ? 12 : 6) + Math.floor(clamp(cue.progress / .88) * 6);
    else if (cue.kind === 'heal' || cue.kind === 'interact') frame = 12 + Math.floor(clamp(cue.progress) * 6);
    else if (cue.kind === 'wait') frame = cue.progress < .5 ? 10 : 11;
  }
  if (cue && target) {
    if (cue.kind === 'down') frame = wagon ? 11 : 21 + Math.floor(clamp(cue.progress) * 3);
    else if ((cue.kind === 'strike' || cue.kind === 'damage') && cue.hit !== false && cue.progress >= cue.impact) frame = (wagon ? 6 : 18) + Math.floor(clamp((cue.progress - cue.impact) / (1 - cue.impact)) * (wagon ? 6 : 3));
  }
  const height = wagon ? 1.2 * ACTOR_FRAME_SIZE / WAGON_ANCHOR.content : 1.25 * ACTOR_FRAME_SIZE / (anchor!.feet - anchor!.head);
  const bottom = .22 - height * (1 - (wagon ? WAGON_ANCHOR.feet : anchor!.feet) / ACTOR_FRAME_SIZE);
  const style: CSSProperties = { width: `${height * 100}%`, height: `${height * 100}%`, left: `${(1 - height) * 50}%`, bottom: `${bottom * 100}%`, transform: `scaleX(${facing})`,
    backgroundImage: `url(${animationUrl(unit.portrait)})`, backgroundSize: `600% ${wagon ? 200 : 400}%`, backgroundPosition: `${frame % 6 * 20}% ${Math.floor(frame / 6) / (wagon ? 1 : 3) * 100}%` };
  return <span className="animated-unit-art unit-art" style={style} data-frame={frame} data-sheet={unit.portrait} aria-hidden="true" />;
}

function centreStyle(battle: Battle, point: Point, size: number): CSSProperties {
  const map = BATTLEFIELDS[battle.mission], x = map.columns[0] + (point.x + .5) * map.cellSize, y = map.rows[0] + (point.y + .5) * map.cellSize;
  return { left: `${x / map.width * 100}%`, top: `${(y - map.tokenSize * .38) / map.height * 100}%`, width: `${size / map.width * 100}%`, height: `${size / map.height * 100}%` };
}

function resultStyle(battle: Battle, cue: PlaybackCue, target: Unit, actor?: Unit): CSSProperties {
  // Float above the head. Near the top edge, use the side opposite the
  // attacker where possible and leave room for a second line of text.
  const last = BATTLEFIELDS[battle.mission].columns.length - 2;
  const left = target.x > last - 4 || (target.x >= 4 && !!actor && actor.x > target.x);
  const above = target.y >= 3;
  const point = above
    ? { x: Math.max(1, Math.min(last - 1, target.x)), y: target.y - 1.1 }
    : { x: target.x + (left ? -.63 : .63), y: target.y + (target.y === 0 ? .5 : -.3) };
  const { top, left: x } = centreStyle(battle, point, 0);
  return { top, left: x, width: 'max-content', transform: above ? 'translate(-50%,-100%)' : `translate(${left ? '-100%' : '0'},-50%)`,
    marginTop: `${-(cue.progress - cue.impact) * 28}px` };
}

export function CombatEffects({ battle, cue }: { battle: Battle; cue: PlaybackCue | null }) {
  // The director carries the attack's effect into both camera steps.
  if (!cue || cue.kind === 'camera-in' || cue.kind === 'camera-out') return null;
  const actor = battle.units.find(u => u.id === cue.actor), target = battle.units.find(u => u.id === cue.target);
  let point = cue.point ?? target ?? actor;
  const groundImpact = cue.effect === 'root' && actor?.hero === 'natasha';
  const projectile = cue.kind === 'strike' && !groundImpact && actor && target && usesProjectile(actor, cue.mode);
  const release = cue.impact * .5;
  const frame = cue.kind === 'strike' ? effectFrame(cue, !!projectile) : Math.floor(clamp((cue.progress - .22) / .74) * 6);
  const start = projectile ? release : cue.kind === 'strike' || cue.kind === 'damage' ? cue.impact : .22;
  const visible = cue.progress >= start && cue.progress < 1 && !(cue.hit === false && cue.progress >= cue.impact);
  const status = impactLabel(cue);
  if (projectile && actor && target) {
    const t = saturate((cue.progress - release) / (cue.impact - release));
    point = { x: actor.x + (target.x - actor.x) * t, y: actor.y + (target.y - actor.y) * t };
  }
  const fx = cue.effect ? EFFECT_FRAMES[cue.effect] : null;
  return <>
    {fx && point && visible ? <span key={cue.id} className={`battle-effect effect-${cue.effect} ${cue.critical ? 'critical-effect' : ''}`} data-effect={cue.effect} data-frame={frame}
      style={{ ...centreStyle(battle, point, (cue.effect === 'potion' ? 112 : cue.kind === 'interact' ? 180 : cue.critical ? 250 : 202) * 224 / 192), backgroundImage: `url(${animationUrl(fx.sheet)})`, backgroundSize: '600% 600%', backgroundPosition: `${frame * 20}% ${fx.row * 20}%`, transform: `translate(-50%,-50%)${projectile && actor && target && target.x < actor.x ? ' scaleX(-1)' : ''}`, opacity: cue.progress > .88 ? (1 - cue.progress) / .12 : 1 }} aria-hidden="true" /> : null}
    {target && cue.progress >= cue.impact && ['strike', 'heal', 'damage'].includes(cue.kind) ? <span className={`action-result ${cue.kind === 'heal' ? 'healing' : ''} ${cue.critical ? 'critical-result' : ''}`} style={resultStyle(battle, cue, target, actor)}>
      {cue.kind === 'heal' && !cue.amount && status ? <small className="shield-result">{status}</small> : <>
        {cue.hit === false ? '闪避' : cue.kind === 'heal' ? `+${cue.amount ?? 0}` : `${cue.critical ? '暴击 ' : '−'}${cue.amount ?? 0}`}
        {status ? <small>{status}</small> : null}
      </>}
    </span> : null}
  </>;
}
