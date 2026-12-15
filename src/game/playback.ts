import { equipmentLabel } from './actor-art';
import { at, distance, key, passable } from './battle';
import { abilityFor, hitStatus } from './career-arts';
import type { ActionVisual, Battle, BattleAction, Mode, Point, Unit } from './types';

export type EffectName = 'slash' | 'arrow' | 'arcane' | 'disarm' | 'root' | 'fire' | 'heal' | 'shield' | 'potion' | 'device' | 'loot' | 'portal';
export interface PlaybackStep {
  id: string; kind: ActionVisual['kind'] | 'down' | 'spawn' | 'camera-in' | 'camera-out'; actor?: string; target?: string;
  duel?: { left: string; right: string };
  secondary?: boolean;
  mode?: Mode; label: string; detail: string; amount?: number;
  critical?: boolean; hit?: boolean; effect?: EffectName; path?: Point[];
  point?: Point; duration: number; impact: number; before: Battle; after: Battle;
}
export interface PlaybackCue extends PlaybackStep { progress: number }

export function impactLabel(cue:PlaybackStep) {
  const target = cue.after.units.find(u => u.id === cue.target);
  if (!target) return '';
  if (cue.kind === 'heal' && cue.effect === 'shield') return '护盾 ' + target.shield;
  if (cue.kind !== 'strike' || !cue.hit) return '';
  const actor = cue.before.units.find(u => u.id === cue.actor);
  return actor ? hitStatus(abilityFor(actor,cue.mode ?? 'attack')?.effect,target) : '';
}

// The live region should announce the result on the same frame as HP changes.
export function playbackCaption(cue: PlaybackCue | null, fallback: string) {
  if (!cue) return fallback;
  const waiting = cue.kind === 'strike' || cue.kind === 'heal' || cue.kind === 'damage';
  return waiting && cue.progress < cue.impact ? cue.label : cue.detail;
}

export function movementRoute(b: Battle, unit: Unit, from: Point, to: Point): Point[] {
  if (distance(from, to) === 0) return [from];
  const queue = [from], paths = new Map<string, Point[]>([[key(from), [from]]]);
  for (let i = 0; i < queue.length; i++) {
    const p = queue[i];
    for (const n of [{ x: p.x + 1, y: p.y }, { x: p.x - 1, y: p.y }, { x: p.x, y: p.y + 1 }, { x: p.x, y: p.y - 1 }]) {
      const occupant = at(b, n);
      const blocked = occupant && occupant.id !== unit.id && (unit.side === 'neutral' ? occupant.side !== 'ally' : occupant.side !== unit.side);
      if (!passable(b, n) || paths.has(key(n)) || blocked) continue;
      const path = [...paths.get(key(p))!, n];
      if (key(n) === key(to)) return path;
      paths.set(key(n), path); queue.push(n);
    }
  }
  return [from, to];
}

export function effectFor(actor: Unit, visual: ActionVisual): EffectName {
  if (visual.kind === 'heal') return visual.interaction === 'potion' ? 'potion' : visual.effect === 'shield' ? 'shield' : 'heal';
  if (visual.kind === 'damage') return visual.effect === 'burn' ? 'fire' : 'root';
  if(visual.interaction==='valve') return 'device';
  if(visual.interaction==='rally') return visual.effect==='shield' ? 'shield' : 'heal';
  if (visual.kind === 'interact') return visual.interaction === 'device' ? 'device' : visual.interaction === 'cache' ? 'loot' : visual.interaction === 'exit' ? 'portal' : 'shield';
  if (visual.mode === 'skill' || visual.mode === 'art') {
    const effect = abilityFor(actor,visual.mode)?.effect;
    if (effect === 'disarm' || effect === 'root') return effect;
    if (effect === 'burn') return 'fire';
  }
  return actor.magic ? 'arcane' : actor.range[0] > 1 || ['alu', 'sam', 'sun'].includes(actor.hero ?? '') ? 'arrow' : 'slash';
}

// Replay the actual resolved events. Never roll combat a second time or infer
// an attack's result from net HP: counters, misses and follow-ups stay separate.
export function buildPlayback(before: Battle, next: Battle, action: BattleAction): PlaybackStep[] {
  if (action.type === 'REWIND' || before.mission !== next.mission) return [];
  const steps: PlaybackStep[] = [];
  // Playback needs a visual snapshot, not the nested rewind history at every frame.
  let work = structuredClone({ ...before, past: [] }), strikes = 0;
  const primary = action.type === 'COMBAT' ? action.id : next.logs.find(l => l.id > before.serial && l.visual?.kind === 'strike')?.visual?.actor;
  for (const entry of next.logs.filter(l => l.id > before.serial && l.visual)) {
    const v = entry.visual!, actor = work.units.find(u => u.id === v.actor), target = work.units.find(u => u.id === v.target);
    if (!actor && !target) continue;
    const after = structuredClone(work), a = after.units.find(u => u.id === v.actor), t = after.units.find(u => u.id === v.target);
    // Brace, siphon and the extra pulse recipients resolve independently,
    // but the initiating skill has already been performed.
    const secondary = v.kind === 'heal' && !!v.mode && steps.some(s =>
      s.actor === v.actor && s.mode === v.mode && (s.kind === 'strike' || s.kind === 'heal'));
    let label = actor?.name ?? target!.name, duration = 1050, effect: EffectName | undefined, path: Point[] | undefined;
    if (v.kind === 'move' && actor && a && v.from && v.to) {
      path = movementRoute(work, actor, v.from, v.to); a.x = v.to.x; a.y = v.to.y;
      a.escaped = next.units.find(u => u.id === a.id)?.escaped ?? a.escaped;
      label += actor.id === 'heater' ? ' · 护送前进' : actor.side === 'neutral' ? ' · 车队前进' : ' · 移动'; duration = Math.max(440, (path.length - 1) * 180 + 160);
      if (actor.id === 'heater' && after.field) after.field.pushed = next.turn;
    } else if (v.kind === 'strike' && actor) {
      const skill = abilityFor(actor,v.mode ?? 'attack')?.name ?? equipmentLabel(actor);
      const phase = strikes++ === 0 ? '' : actor.id === primary ? '追击 · ' : strikes === 2 ? '反击 · ' : '反击追击 · ';
      label = phase + actor.name + ' · ' + skill; duration = v.mode === 'skill' || v.mode === 'art' ? 1450 : 1150; effect = effectFor(actor, v);
    } else if (v.kind === 'heal' && target && next.mission === 'beacon' && (action.type === 'OPERATE' || action.type === 'ENEMY_STEP')) {
      label += action.type === 'OPERATE' ? (v.effect === 'shield' ? ' · 北灯护佑' : ' · 南灯救护') : ' · 病舍接应';
      duration = 360; effect = effectFor(target, v);
    } else if (secondary && actor) {
      const skill = abilityFor(actor, v.mode ?? 'skill');
      const result = v.effect === 'shield' ? '架盾' : skill?.tactic === 'siphon' ? '回收生命' : '受援';
      label = (target?.name ?? actor.name) + ' · ' + (skill?.name ?? '援护') + ' · ' + result;
      duration = 620; effect = effectFor(actor, v);
    } else if (v.kind === 'heal' && actor) {
      label += ' · ' + (v.interaction === 'potion' ? '使用药剂' : abilityFor(actor,v.mode ?? 'skill')?.name ?? '援护');
      duration = 1550; effect = effectFor(actor, v);
    } else if (v.kind === 'damage') {
      label = v.effect === 'burn' ? '灼烧伤害' : actor ? actor.name+' · 波及' : next.mission === 'beacon' ? '潮水漫桥' : '桥面脉冲'; effect = v.effect === 'burn' ? 'fire' : 'root'; duration = 1000;
    } else if (v.kind === 'interact' && actor) {
      const harbor = next.mission === 'beacon' && action.type === 'OPERATE';
      if (harbor) {
        const node = action.node;
        label += ' · ' + (node === 'rescue' ? '绞盘救援' : node === 'signal' ? '发出归航信号' : node === 'north' ? '点亮北引灯' : '点亮南引灯');
        after.field?.opened.push(node);
        if (node === 'rescue') after.cache = true;
      } else if (action.type === 'OPERATE' && next.mission === 'foundry') {
        label += ' · ' + (action.node === 'gauge' ? '交回水压表' : action.node === 'north' ? '复位北闸' : '复位南闸');
        after.field = structuredClone(next.field);
      } else label += ' · ' + ({ device: '关闭调配器', cache: '取回药箱', escort: '护送车队', exit: '完成撤离', potion: '药剂', valve:'校验阀台', rally:'战团接应' }[v.interaction ?? 'cache']);
      effect = effectFor(actor, v); duration = v.interaction === 'rally' ? 380 : v.interaction === 'exit' ? 1500 : 950;
      if (v.interaction === 'device') after.device = true;
      if (v.interaction === 'cache') after.cache = true;
    } else if (v.kind === 'wait') { label += ' · 待命'; duration = 440; }
    if (a && !secondary && v.mode === 'art' && (v.kind === 'strike' || v.kind === 'heal')) {
      const spent = next.units.find(u => u.id === a.id);
      if (spent) { a.artUses = spent.artUses; a.durability = spent.durability; }
    }
    if (t && v.hp !== undefined) t.hp = v.hp;
    if (t && v.shield !== undefined) t.shield = v.shield;
    if (t && v.hit && t.hp > 0) {
      if (v.effect === 'disarm' && !t.magic) t.disarm = 1;
      if (v.effect === 'root') t.root = 1;
      if (v.effect === 'burn') t.burn = 1;
      if (v.effect === 'break') t.armorBreak = 1;
    }
    steps.push({ id: `${next.mission}:${entry.id}`, kind: v.kind, actor: v.actor, target: v.target, mode: v.mode, secondary, label, detail: entry.text,
      amount: entry.amount, critical: v.critical, hit: v.hit, effect, path, point: v.to, duration, impact: secondary ? .32 : .56, before: work, after });
    work = after;
    if (t && t.hp <= 0 && target && target.hp > 0) {
      steps.push({ id: `${entry.id}:down`, kind: 'down', target: t.id, label: `${t.name} · ${t.side === 'ally' ? '撤退' : '倒下'}`, detail: '本次交战结束', duration: 820, impact: 1, before: work, after: work });
    }
  }
  for (const unit of next.units.filter(u => !before.units.some(old => old.id === u.id))) {
    const after = structuredClone(work); after.units.push(structuredClone(unit));
    steps.push({ id: `spawn:${unit.id}`, kind: 'spawn', target: unit.id, label: `${unit.name} · 增援抵达`, detail: '下一敌方阶段开始行动', effect: 'portal', point: unit, duration: 1000, impact: .2, before: work, after }); work = after;
  }
  return steps;
}

export function movingPoint(cue: PlaybackCue): Point | null {
  if (!cue.path?.length) return null;
  const progress = (Number.isFinite(cue.progress) ? Math.max(0, Math.min(1, cue.progress / .9)) : 0) * (cue.path.length - 1), i = Math.min(cue.path.length - 1, Math.floor(progress));
  const a = cue.path[i], b = cue.path[Math.min(i + 1, cue.path.length - 1)], t = progress - i;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
