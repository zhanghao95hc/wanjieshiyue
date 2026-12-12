import { fieldNodes, guarded, relayPosts } from './expedition';
import type { BattleCore, Point, Unit } from './types';

type Distance = (a: Point, b: Point) => number;
export type EnemyOrder = {
  title: string;
  detail: string;
  // Rendezvous on a quiet turn. An attack is still constrained by real movement and range.
  rally?: Point;
  post?: { center: Point; radius: number };
  priority?: (target: Unit, from: Point) => number;
};

export const gridLabel = (p: Point) => String.fromCharCode(65 + p.x) + (p.y + 1);

// Derive duties entirely from the current board. Reinforcements, rewind and older
// playthroughs therefore need no extra state, and inspecting never advances the RNG.
export function enemyOrder(b: BattleCore, actor: Unit, distance: Distance): EnemyOrder {
  const living = (id: string) => b.units.find((u) => u.id === id && u.hp > 0 && !u.escaped);
  const protect = (title: string, center: Point, name: string, radius: number): EnemyOrder => ({
    title,
    detail: `围绕${name}（${gridLabel(center)}）布防，离岗最多${radius}格。`,
    rally: { x: center.x - 1, y: center.y },
    post: { center, radius },
    priority: (target) => (distance(target, center) <= 2 ? 3 : 0),
  });
  const sentry = { title: '固守', detail: '不离岗，只攻击射程内的目标。' };
  if (b.mission === 'testimony') {
    const cart = living('witness');
    if (cart && actor.id === 'flank') {
      return {
        title: '绕后牵制',
        detail: '从西侧逼近证人车，优先牵制后排护卫。',
        rally: { x: cart.x - 1, y: cart.y },
        priority: (target, from) => (target.x < cart.x ? 3 : 0) + (from.x < cart.x ? 1 : 0),
      };
    }
    if (cart && (actor.id === 'east0' || actor.id === 'east1')) {
      const north = actor.id === 'east0';
      return {
        title: north ? '北侧包抄' : '南侧包抄',
        detail: '东门援军分路逼近证人车。',
        rally: { x: cart.x, y: cart.y + (north ? -1 : 1) },
        priority: (_, from) => ((north ? from.y < cart.y : from.y > cart.y) ? 2 : 0),
      };
    }
  }
  if (b.mission === 'warrant') {
    const courier = living('courier');
    if (actor.id === 'courier') return sentry;
    if (courier && actor.id === 'escort') return protect('护令', courier, courier.name, 2);
    if (courier && actor.id === 'gate3') {
      return {
        title: '掩护信使',
        detail: '优先阻拦进入信使三格内的伙伴。',
        rally: { x: courier.x - 3, y: courier.y + 1 },
        priority: (target) => (distance(target, courier) <= 3 ? 3 : 0),
      };
    }
  }
  if (b.mission === 'foundry' && b.field) {
    if (actor.id.startsWith('keeper-')) return sentry;
    const carrier = b.field.carrier && living(b.field.carrier);
    if (carrier) {
      return {
        title: '拦截水压表',
        detail: '优先阻拦携带水压表的' + carrier.name + '，封堵西岸交表路线。',
        rally: carrier,
        priority: (target) => target.id === carrier.id ? 6 : 0,
      };
    }
    if (['post1', 'post4', 'patrol0', 'patrol1'].includes(actor.id)) {
      const assigned = actor.id === 'post1' || actor.id === 'patrol1' ? 'south' : 'north';
      const remaining = fieldNodes(b).filter((node) => !b.field!.opened.includes(node.id));
      const gate = remaining.find((node) => node.id === assigned) ?? remaining[0];
      if (gate)
        return protect(gate.id === assigned ? '守' + gate.name : '驰援' + gate.name, gate, gate.name, 3);
    }
  }
  if (b.mission === 'beacon' && b.field) {
    const nodes = fieldNodes(b);
    const north = nodes.find((n) => n.id === 'north')!;
    const south = nodes.find((n) => n.id === 'south')!;
    const tower = nodes.find((n) => n.id === 'signal')!;
    const winch = nodes.find((n) => n.id === 'rescue')!;
    if (relayPosts(b).length) {
      const center = ['fogmaster', 'jetty', 'beacon-east-1'].includes(actor.id) ? winch : tower;
      return {
        ...protect('打断' + center.name + '接应', center, center.name, 3),
        priority: (target) => distance(target, center) <= 1 ? 7 : 0,
      };
    }
    if (actor.id === 'fogmaster') return protect('守塔', tower, tower.name, 2);
    if (actor.id === 'jetty') {
      if (!guarded(b, winch) && !b.cache) return protect('封锁绞盘', winch, winch.name, 2);
      return protect('退守塔下', tower, tower.name, 2);
    }
    const patrol = actor.id.startsWith('beacon-east-');
    const flank = actor.id === 'lookout' || actor.id === 'dockhand';
    const assigned = ['beacon-north', 'lookout', 'beacon-east-1'].includes(actor.id) ? north : south;
    const remaining = [north, south].filter((n) => !b.field!.opened.includes(n.id));
    const lamp = remaining.includes(assigned) ? assigned : patrol ? remaining[0] : undefined;
    if (lamp) {
      const task = patrol ? '驰援' : flank ? '拦截' : '守';
      const name = flank ? (lamp === north ? '北桥' : '南桥') : lamp.name;
      return protect(task + name, flank ? { x: lamp.x - 1, y: lamp.y } : lamp, name, flank ? 3 : 1);
    }
    return protect('回防灯塔', tower, tower.name, 3);
  }
  if (b.mission === 'kiln' && b.field) {
    const valve = fieldNodes(b)[0];
    const open = b.field.opened.includes(valve.id);
    if (b.field.priority === 'ward' && (actor.id === 'post3' || actor.id === 'overseer')) {
      if (open) {
        return {
          title: '打断值守',
          detail: '南阀已开，优先逼退一格内的值守者。',
          rally: valve,
          priority: (target) => (distance(target, valve) <= 1 ? 3 : 0),
        };
      }
      if (actor.id === 'post3') return protect('守南阀', valve, valve.name, 3);
    }
    if (b.field.priority === 'pump') {
      const boss = living('overseer');
      if (actor.id === 'post3' && boss) return protect('接应监工', boss, boss.name, 2);
      if (!open && ['overseer', 'post3', 'post4'].includes(actor.id)) {
        return protect('守北阀', valve, valve.name, 3);
      }
    }
  }
  if (actor.ai === 'guard') return { title: '警戒', detail: '五格内出现目标才离开阵位。' };
  if (actor.ai === 'sabotage' && b.units.some((u) => u.side === 'neutral' && u.hp > 0 && !u.escaped))
    return { title: '拦车', detail: '有机会时优先攻击护送目标。' };
  return { title: '追击', detail: '没有攻击机会时靠近最近的目标。' };
}

// Someone reassigned to the other gate may need several turns to get there.
// If no square in the new radius is legal, make as much progress as possible.
export function postPositions(order: EnemyOrder, points: Point[], distance: Distance) {
  const post = order.post;
  if (!post) return points;
  const closest = Math.min(...points.map((p) => distance(p, post.center)));
  const limit = Math.max(post.radius, closest);
  return points.filter((p) => distance(p, post.center) <= limit);
}
