import { prepareTechniqueArt } from '../scene/skill-ink';
import { actorArt } from '../game/actor-art';
import { cinematicEase, flatAttackPose, saturate, zhaoThrust } from '../game/motion';
import { flatActionLayout } from '../game/action-effects';
import { impactLabel } from '../game/playback';
import { expeditionActor,expeditionPose } from '../game/animation-assets';
import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { ACTOR_ANCHORS, ACTOR_FRAME_SIZE, WAGON_ANCHOR, animationUrl, EFFECT_FRAMES } from '../game/animation-assets';
import { BATTLEFIELDS } from '../game/battlefield';
import type { PlaybackCue } from '../game/playback';
import type { Battle, Point, Unit } from '../game/types';
import { Portrait } from './Portrait';

const loaded = new Map<string, Promise<void>>();
export function useAnimationAssets(battle: Battle | null) {
  const key = battle ? [...new Set([...battle.units.map(actorArt), ...(['bridge','testimony','foundry','beacon'].includes(battle.mission) ? ['bandit', 'archer'] : []), 'fx-impact', 'fx-support'])].sort().join('|') : '';
  const [state, setState] = useState<{ key: string; status: 'loading' | 'ready' | 'error' }>({ key: '', status: 'ready' });
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!key) return;
    prepareTechniqueArt();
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

export function AnimatedUnitArt({ unit, cue, facing, reduced = false }: { unit: Unit; cue: PlaybackCue | null; facing: number; reduced?: boolean }) {
  const anchor = ACTOR_ANCHORS[unit.portrait], wagon = unit.portrait === 'wagon';
  const art = actorArt(unit);
  if (cue?.secondary) cue = null;
  // Reduced playback shows a single contact pose, never six poses in 320 ms.
  if (reduced && cue) {
    if (cue.kind === 'move' || cue.kind === 'wait') cue = null;
    else if (cue.kind === 'down') cue = { ...cue, progress: .85 };
    else cue = cue.progress < cue.impact ? null : { ...cue, progress: cue.impact };
  }
  if(expeditionActor(art)){
    const frame=expeditionPose(unit.id,cue,art);
    const style:CSSProperties={width:'173.6%',height:'173.6%',left:'-36.8%',bottom:'4.6%',transform:`scaleX(${facing})`,backgroundImage:`url(${animationUrl(art)})`,backgroundSize:'400% 200%',backgroundPosition:`${frame%4/3*100}% ${Math.floor(frame/4)*100}%`};
    return <span className="animated-unit-art unit-art" style={style} data-frame={frame} data-sheet={art} aria-hidden="true"/>;
  }
  if (!anchor && !wagon) return <Portrait id={unit.portrait} className="unit-art" />;
  // Natasha's first attack cell already aims her pistol. Use her relaxed recovery.
  let frame = wagon ? 0 : art === 'natasha' ? 11 : 6;
  const actor = cue?.actor === unit.id, target = cue?.target === unit.id;
  if (cue && actor) {
    if (cue.kind === 'move' && cue.progress < .9) {
      const cycles = Math.max(1, Math.round(cue.duration * .9 / (wagon ? 650 : 520)));
      frame = Math.floor(cue.progress / .9 * cycles * 6) % 6;
    } else if (!wagon && ['strike', 'heal', 'interact'].includes(cue.kind)) {
      const special = cue.kind !== 'strike' || cue.mode === 'skill' || cue.mode === 'art';
      const pose = flatAttackPose(cue);
      // This one painted recovery faces away from the opponent.
      frame = special && art === 'bandit' && pose === 4 ? 17 : (special ? 12 : 6) + pose;
      // The painted flourish rises in 15. Resolve the charge with the
      // extended horizontal pose in 9, then lower the tip in 16.
      if (zhaoThrust(cue, art) === 'extend') frame = 9;
    }
  }
  if (cue && target) {
    if (cue.kind === 'down') frame = wagon ? 11 : cue.progress < .12 ? 21 : cue.progress < .43 ? 22 : 23;
    else if ((cue.kind === 'strike' || cue.kind === 'damage') && cue.hit !== false && cue.progress >= cue.impact) {
      const t = saturate((cue.progress - cue.impact) / Math.max(.01, 1 - cue.impact));
      if (wagon) frame = 6 + Math.min(5, Math.floor(t * 6));
      else if ((cue.after.units.find(u => u.id === unit.id)?.hp ?? unit.hp) <= 0) frame = t < .23 ? 18 : t < .67 ? 19 : 21;
      else if (t < .84) frame = t < .23 ? 18 : t < .52 ? 19 : 20;
    }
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

function resultStyle(battle: Battle, cue: PlaybackCue, target: Unit, reduced: boolean, actor?: Unit): CSSProperties {
  // Reserve the upper edge for tall poses. For a vertical exchange put
  // the result beside the pair, so it never covers the other combatant.
  const last = BATTLEFIELDS[battle.mission].columns.length - 2;
  const above = target.y >= 3 && !(actor && actor.y < target.y && Math.abs(actor.x - target.x) <= 1);
  const left = target.x > last - 3 || (target.x >= 3 && !!actor && actor.x > target.x);
  const below = !above && actor?.y === target.y &&
    (left ? actor.x < target.x : actor.x > target.x);
  const point = above || below
    ? { x: Math.max(1, Math.min(last - 1, target.x)), y: target.y + (below ? 1.35 : -1.3) }
    : { x: target.x + (left ? -.95 : .95), y: target.y - (target.y === 0 ? -.2 : .24) };
  const { top, left: x } = centreStyle(battle, point, 0);
  const t = saturate((cue.progress - cue.impact) / Math.max(.01, 1 - cue.impact));
  const rise = reduced ? 0 : (1 - (1 - t) ** 3) * (target.y ? 18 : 10);
  const pop = reduced ? 1 : 1 + (cue.critical ? .19 : .1) * (1 - cinematicEase(t / .34));
  return {
    top, left: x, width: 'max-content', marginTop: `-${rise}px`,
    transformOrigin: above ? 'center bottom' : below ? 'center top' : left ? 'right center' : 'left center',
    transform: `translate(${above ? '-50%,-100%' : below ? '-50%,0' : left ? '-100%,-50%' : '0,-50%'}) scale(${pop})`,
    opacity: reduced ? 1 : 1 - cinematicEase((t - .8) / .2),
  };
}

function ActionResult({ battle, cue, target, actor, status, reduced }: {
  battle: Battle; cue: PlaybackCue; target: Unit; actor?: Unit; status: string; reduced: boolean;
}) {
  const heal = cue.kind === 'heal', miss = cue.hit === false;
  return <span className={`action-result ${heal ? 'healing' : ''} ${miss ? 'evaded' : ''} ${cue.critical ? 'critical-result' : ''}`} style={resultStyle(battle, cue, target, reduced, actor)}>
    <ImpactText cue={cue} status={status}/>
  </span>;
}

export function ImpactText({ cue, status = impactLabel(cue) }: { cue: PlaybackCue; status?: string }) {
  const heal = cue.kind === 'heal', miss = cue.hit === false;
  const previous = cue.before.units.find(u => u.id === cue.target);
  const current = cue.after.units.find(u => u.id === cue.target);
  const absorbed = !heal && !miss && previous && current ? Math.max(0, previous.shield - current.shield) : 0;
  const value = cue.amount ?? 0;
  const shieldOnly = heal && !value && status;
  const text = miss ? '闪避' : heal ? `+${value}` : absorbed && !value ? '抵挡' : `${cue.critical ? '暴击 ' : '−'}${value}`;
  return <>
    {shieldOnly ? <small className="shield-result">{status}</small> : <>
      {text}
      {absorbed > 0 && <small className="shield-result">护盾 −{absorbed}</small>}
      {status && <small>{status}</small>}
    </>}
  </>;
}

export function CombatEffects({ battle, cue, reduced = false }: { battle: Battle; cue: PlaybackCue | null; reduced?: boolean }) {
  // The director carries the attack's effect into both camera steps.
  if (!cue || cue.kind === 'camera-in' || cue.kind === 'camera-out') return null;
  const actor = battle.units.find(u => u.id === cue.actor), target = battle.units.find(u => u.id === cue.target);
  const status = impactLabel(cue);
  const sprite = cue.effect && flatActionLayout(battle, cue, reduced)?.sprite;
  const fx = cue.effect && EFFECT_FRAMES[cue.effect];
  const map = BATTLEFIELDS[battle.mission];
  return <>
    {fx && sprite && sprite.visible && <span key={cue.id} className={`battle-effect effect-${cue.effect} ${cue.critical ? 'critical-effect' : ''}`}
      data-effect={cue.effect} data-frame={sprite.frame} aria-hidden="true" style={{
        left: `${100 * sprite.point.x / map.width}%`, top: `${100 * sprite.point.y / map.height}%`,
        width: `${100 * sprite.size / map.width}%`, height: `${100 * sprite.size / map.height}%`,
        backgroundImage: `url(${animationUrl(fx.sheet)})`, backgroundSize: '600% 600%',
        backgroundPosition: `${sprite.frame * 20}% ${fx.row * 20}%`,
        transform: `translate(-50%,-50%) scaleX(${sprite.side}) rotate(${sprite.angle}rad)`, opacity: sprite.opacity,
      }} />}
    {target && cue.progress >= cue.impact && ['strike', 'heal', 'damage'].includes(cue.kind) &&
      <ActionResult battle={battle} cue={cue} target={target} actor={actor} status={status} reduced={reduced}/>}
  </>;
}
