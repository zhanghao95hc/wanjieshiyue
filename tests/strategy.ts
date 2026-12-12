// A deterministic, probability-aware player policy for complete-mission regression tests.
// It never reads the random seed, changes stats, or bypasses legal actions.
import { alive, available, convoyMarchAvailable, distance, forecast, movement, rescuedCount, targetLegal } from '../src/game/battle';
import { fieldNodes, guarded, operable, relayPosts } from '../src/game/expedition';
import type { Battle, BattleAction, Point, Unit } from '../src/game/types';

type Candidate = { score: number; action: BattleAction };
export function planNext(b: Battle): BattleAction | null {
  if (b.status !== 'playing') return null;
  if (b.phase === 'enemy') return { type: 'ENEMY_STEP' };
  if (convoyMarchAvailable(b)) return { type: 'ADVANCE_CONVOY' };
  const ready = b.units.filter(u => available(b, u));
  if (!ready.length) return { type: 'END_TURN' };
  const enemies = b.units.filter(u => u.side === 'enemy' && alive(u));
  const wagons = b.units.filter(u => u.side === 'neutral' && alive(u));
  const relay = relayPosts(b);
  const candidates: Candidate[] = [];
  const add = (score: number, actor: Unit, point: Point, action: BattleAction) => {
    const moved = distance(actor, point) > 0;
    candidates.push({ score: score - (moved ? .3 : 0), action: moved ? { type: 'MOVE', id: actor.id, ...point } : action });
  };
  for (const actor of ready) {
    const points = actor.moved ? [`${actor.x},${actor.y}`] : [...movement(b, actor).keys()];
    for (const k of points) {
      const [x, y] = k.split(',').map(Number), point = { x, y }, temp = { ...actor, ...point };
      for (const target of b.units.filter(alive)) {
        for (const mode of ['attack', 'skill'] as const) {
          if (!targetLegal(b, temp, target, mode)) continue;
          const f = forecast(b, temp, target, mode);
          if (f.heal) {
            if (f.damage < 6 || target.hp / target.maxHp > .65) continue;
            add(55 + f.damage + (target.side === 'neutral' ? 15 : 0) + (target.id === 'lan' ? 10 : 0), actor, point, { type: 'COMBAT', id: actor.id, target: target.id, mode });
          } else {
            const expected = f.damage * f.hits * f.hit / 100;
            const counter = mode === 'skill' && actor.hero === 'harry' && !target.magic ? 0 : (f.counter?.damage ?? 0) * (f.counter?.hits ?? 0);
            const score = 35 + expected + (f.damage * f.hits >= target.hp ? 35 : 0) + (target.name === '归零会执事' ? 6 : 0) - counter * .8 - (mode === 'skill' ? 1 : 0) - (counter >= actor.hp ? 120 : 0);
            add(score, actor, point, { type: 'COMBAT', id: actor.id, target: target.id, mode });
          }
        }
      }
      if (b.field) {
        for (const n of fieldNodes(b)) {
          const task = n.id === 'heater' ? 170 : n.id === 'gauge' ? 190 : 150;
          if (operable(b,temp,n)) add(task-distance(temp,n),actor,point,{type:'OPERATE',id:actor.id,node:n.id});
          if (relay.includes(n) && distance(temp,n)<=1 &&
              !b.units.some(u=>u.side==='ally' && alive(u) && u.acted && distance(u,n)<=1)) {
            add(132 - distance(temp,n),actor,point,{type:'WAIT',id:actor.id});
          }
          if (b.mission==='kiln' && n.id==='south' && b.field.priority==='ward' && b.field.held<2 && b.field.opened.length && distance(temp,n)<=1 &&
              !b.units.some(u=>u.side==='ally'&&alive(u)&&u.acted&&distance(u,n)<=1)) {
            add(130,actor,point,{type:'WAIT',id:actor.id});
          }
        }
      }
      if (b.mission === 'bridge') {
        if (!b.device && distance(temp, { x: 10, y: 2 }) <= (actor.hero === 'natasha' ? 2 : 1)) add(87, actor, point, { type: 'INTERACT', id: actor.id, what: 'device' });
        if (!b.cache && distance(temp, { x: 3, y: 7 }) <= 1) add(23, actor, point, { type: 'INTERACT', id: actor.id, what: 'cache' });
        for (const w of wagons) if (distance(temp, w) <= 1 && !enemies.some(e => distance(e, w) < 4)) add(50 + w.x * .2, actor, point, { type: 'INTERACT', id: actor.id, what: 'escort', target: w.id });
        if (actor.id === 'lan' && x >= 12 && [4, 5].includes(y) && rescuedCount(b) >= 1 && wagons.length === 0 && b.device && b.cache) add(300, actor, point, { type: 'INTERACT', id: actor.id, what: 'exit' });
      }
    }
    if (actor.hp / actor.maxHp < .4 && actor.potions > 0) candidates.push({ score: 60, action: { type: 'POTION', id: actor.id } });
  }
  if (candidates.length) return candidates.sort((a, c) => c.score - a.score)[0].action;
  // Move towards a useful task when no action can be taken from this turn's reachable cells.
  for (const actor of ready.filter(u => !u.moved)) {
    let goals: Point[];
    const pending=fieldNodes(b).filter(n=>!b.field?.opened.includes(n.id) &&
      (n.id !== 'gauge' || b.field?.carrier === actor.id) &&
      ((b.mission!=='beacon' && n.id!=='heater')||!guarded(b,n)));
    const uncovered = relay.filter(n=>!b.units.some(u=>u.side==='ally' && alive(u) && distance(u,n)<=1));
    if (uncovered.length) goals=uncovered;
    else if (pending.length) goals=pending;
    else if (b.field?.carrier) goals=b.units.filter(u=>u.id===b.field?.carrier);
    else if (b.mission==='kiln' && b.field?.priority==='ward') goals=fieldNodes(b);
    else if (b.mission === 'bridge' && !b.device && actor.id === 'natasha') goals = [{ x: 10, y: 2 }];
    else if (enemies.length) goals = enemies;
    else if (b.mission === 'bridge' && !b.device) goals = [{ x: 10, y: 2 }];
    else if (b.mission === 'bridge' && !b.cache && actor.id === 'brun') goals = [{ x: 3, y: 7 }];
    else if (wagons.length) goals = wagons;
    else if (actor.id === 'lan') goals = [{ x: 12, y: 4 }];
    else goals = [{ x: 11, y: 3 }];
    const initial = Math.min(...goals.map(g => distance(actor, g)));
    let best: Point | null = null, bestDist = initial;
    for (const k of movement(b, actor).keys()) {
      const [x, y] = k.split(',').map(Number), p = { x, y }, d = Math.min(...goals.map(g => distance(p, g)));
      if (d < bestDist) { bestDist = d; best = p; }
    }
    if (best) return { type: 'MOVE', id: actor.id, ...best };
    // Clear the road for the convoy once combat has ended.
    if (!enemies.length && actor.id !== 'lan' && [4, 5].includes(actor.y)) {
      for (const k of movement(b, actor).keys()) {
        const [x, y] = k.split(',').map(Number);
        if (![4, 5].includes(y) && x >= 8) return { type: 'MOVE', id: actor.id, x, y };
      }
    }
  }
  const actor = ready.find(u => u.moved) ?? ready[0];
  return { type: 'WAIT', id: actor.id };
}
