import { alive, at, pulseTurn } from './battle';
import {
  beaconState, cartDelivered, cartProgress, fieldMarker, fieldNodes, firstLight, guarded,
  relayPosts, rescueDeadline, staffed, type FieldNode,
} from './expedition';
import type { BattleCore, Unit } from './types';

// Rows of the transparent field-pieces atlas, in reading order.
export const illustrations = [
  'north', 'south', 'signal', 'rescue', 'valve', 'gauge', 'device', 'cache', 'heater',
] as const;
export type Illustration = typeof illustrations[number];
export interface FieldEntry extends FieldNode {
  detail: string;
  done: boolean;
  piece?: Illustration;
  actor?: Unit;
  caption?: string;
  occupied?: boolean;
  urgent?: boolean;
  retired?: boolean;
}

export function pieceFor(mission: BattleCore['mission'], id: string): Illustration {
  if (id === 'north' || id === 'south') return mission === 'beacon' ? id : 'valve';
  if (id === 'signal' || id === 'rescue' || id === 'heater' || id === 'gauge') return id;
  return 'valve';
}

function mechanism(b: BattleCore, n: FieldNode): FieldEntry {
  const f = b.field!;
  const done = f.opened.includes(n.id);
  const base = { ...n, done, occupied: !!at(b, n), caption: fieldMarker(b, n) };
  if (b.mission === 'beacon') {
    const piece = pieceFor(b.mission, n.id);
    // An expired or completed rescue still leaves a relay post to defend.
    if (relayPosts(b).includes(n)) {
      const present = staffed(b, n);
      return { ...base, piece, done: present, detail: present ? '已就位 · 坚守' : '一格内待人驻守', urgent: !present };
    }
    const status = beaconState(b, n);
    const bonus = !firstLight(b) && (n.id === 'north' ? '先亮 · 全队护盾 ≥6' : n.id === 'south' ? '先亮 · 全队回复 8' : '');
    const rescue = n.id === 'rescue' && !done;
    return { ...base, piece, detail: bonus || status,
      urgent: rescue && b.turn === rescueDeadline, retired: rescue && b.turn > rescueDeadline };
  }
  if (n.id === 'gauge') return { ...base, piece: 'gauge', detail: done ? '水压表已交回' : '携表者返回交表' };
  if (n.id === 'heater') return { ...base, piece: 'heater', done: cartDelivered(b), detail: cartProgress(b) };
  if (b.mission === 'foundry') return { ...base, piece: 'valve', detail: done ? '已复位' : guarded(b, n) ? '先击退守卫' : '可复位' };
  const holding = done && f.priority === 'ward' && f.held < 2;
  return { ...base, piece: 'valve', done: done && !holding,
    detail: holding ? `值守 ${f.held}/2 轮` : done ? '已开启' : '待开启' };
}

function character(actor: Unit): FieldEntry {
  const { id, name, x, y, hp, maxHp, escaped, side } = actor;
  return { id, name, x, y, actor, done: escaped || (side === 'enemy' && hp <= 0),
    retired: !alive(actor), detail: escaped ? '已撤离' : hp <= 0 ? side === 'enemy' ? '已击退' : '已损毁' : `生命 ${hp} / ${maxHp}` };
}

export function fieldGuide(b: BattleCore): FieldEntry[] {
  const listed = (...ids: string[]) => ids.flatMap(id => {
    const u = b.units.find(unit => unit.id === id);
    return u ? [character(u)] : [];
  });
  switch (b.mission) {
    case 'training': return b.units.filter(u => u.side === 'enemy').map(character);
    case 'testimony': return listed('witness', 'lan');
    case 'warrant': return listed('courier', 'escort');
    case 'bridge': {
      const device = { x: 10, y: 2 }, cache = { x: 3, y: 7 };
      return [...listed('wagon1', 'wagon2'),
        { ...device, id: 'device', name: '调配器', piece: 'device', done: b.device,
          occupied: !!at(b, device), caption: b.device ? '调配器已关闭' : '调配器',
          detail: b.device ? '已关闭' : b.turn >= pulseTurn(b) ? '脉冲生效中' : `第 ${pulseTurn(b)} 轮脉冲` },
        { ...cache, id: 'cache', name: '药箱', piece: 'cache', done: b.cache, retired: b.cache,
          occupied: !!at(b, cache), caption: b.cache ? undefined : '药箱', detail: b.cache ? '已取回' : '相邻取回' }];
    }
    default: {
      const entries = fieldNodes(b).map(n => mechanism(b, n));
      if (b.mission === 'kiln' && b.field?.priority === 'pump') entries.push(...listed('overseer'));
      return entries;
    }
  }
}
