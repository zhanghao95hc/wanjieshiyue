import type { PlaybackStep } from './playback';
import type { Point } from './types';
import { actionTiming } from './motion';

export const CELL_METRES = 2;
export const worldPoint = (p: Point) => ({ x: (p.x - 6.5) * CELL_METRES, z: (p.y - 4.5) * CELL_METRES });
export const gridPoint = (x: number, z: number): Point | null => {
  const p = { x: Math.floor(x / CELL_METRES + 7), y: Math.floor(z / CELL_METRES + 5) };
  return p.x >= 0 && p.x < 14 && p.y >= 0 && p.y < 10 ? p : null;
};

// Add presentation only. All HP, RNG, counters and follow-ups come from the resolver.
export function directExchange(steps: PlaybackStep[]): PlaybackStep[] {
  const first = steps.findIndex(s => s.kind === 'strike' || s.kind === 'heal');
  if (first < 0) return steps;
  const initial = steps[first];
  if (!initial.actor || !initial.target) return steps;
  const duel = { left: initial.actor, right: initial.target };
  let last = first;
  const inDuel = (id?: string) => !id || id === duel.left || id === duel.right;
  while (last + 1 < steps.length) {
    const step = steps[last + 1];
    if (!['strike', 'heal', 'down'].includes(step.kind) || !inDuel(step.actor) || !inDuel(step.target)) break;
    last++;
  }
  const framed = steps.slice(first, last + 1).map(s => ({ ...s, duel, ...actionTiming(s) }));
  return [...steps.slice(0, first),
    { ...initial, id: `${initial.id}:in`, kind: 'camera-in', duel, label: '交战开始', detail: '切入交战视角', duration: 850, impact: 1, after: initial.before },
    ...framed,
    { ...steps[last], id: `${initial.id}:out`, kind: 'camera-out', duel, label: '交战结束', detail: '返回战术视角', duration: 750, impact: 0, before: steps[last].after },
    ...steps.slice(last + 1)];
}

export function exchangeExit(steps: PlaybackStep[], index: number): number {
  const exit = steps.findIndex((s, i) => i >= index && s.kind === 'camera-out');
  return exit < 0 ? steps.length : exit;
}
