import { useCallback, useEffect, useRef, useState } from 'react';
import { buildPlayback } from '../game/playback';
import { directExchange, exchangeExit } from '../game/director';
import type { PlaybackCue, PlaybackStep } from '../game/playback';
import type { Battle, BattleAction } from '../game/types';
import { sound } from '../lib/audio';
import { impactPause } from '../game/motion';

export function useBattlePlayback(actual: Battle | null, paused: boolean, fast: boolean, reduced = false) {
  const [playing, setPlaying] = useState<{ steps: PlaybackStep[]; index: number; progress: number } | null>(null);
  const elapsed = useRef(0), hitSound = useRef('');
  const hold = useRef(0);
  const cancel = useCallback(() => { elapsed.current = 0; hitSound.current = ''; setPlaying(null); }, []);
  const play = useCallback((before: Battle, after: Battle, action: BattleAction) => {
    const steps = directExchange(buildPlayback(before, after, action));
    if (reduced) steps.forEach(step => { step.duration = step.kind === 'move' ? 180 : 320; });
    elapsed.current = 0; hitSound.current = ''; hold.current = 0;
    setPlaying(steps.length ? { steps, index: 0, progress: 0 } : null);
  }, [reduced]);
  const skip = useCallback(() => {
    setPlaying(current => {
      if (!current) return null;
      const index = exchangeExit(current.steps, current.index);
      if (current.steps[current.index].kind === 'camera-out') return current;
      elapsed.current = 0;
      hold.current = 0;
      return index < current.steps.length ? { ...current, index, progress: 0 } : null;
    });
  }, []);
  const step = playing?.steps[playing.index];
  useEffect(() => {
    if (!step || paused) return;
    let frame = 0, last = performance.now(), bucket = -1;
    const duration = step.duration * (fast ? .58 : 1);
    const tick = (now: number) => {
      // The first RAF timestamp may predate an effect registered in that frame.
      const delta = Math.max(0, Math.min(64, now - last)); last = now;
      if (hold.current > 0) { hold.current = Math.max(0, hold.current-delta); frame=requestAnimationFrame(tick); return; }
      elapsed.current += delta;
      const progress = Math.min(1, elapsed.current / duration);
      if (progress >= step.impact && hitSound.current !== step.id) {
        hitSound.current = step.id;
        hold.current = impactPause(step, reduced);
        const actor = step.before.units.find(u => u.id === step.actor);
        if (step.kind === 'strike') sound(step.hit === false ? 'miss' : step.effect === 'fire' ? 'fire' : actor?.magic ? 'spell' : actor?.hero === 'zhao' || actor?.hero === 'brun' ? 'spear' : actor && actor.range[0] > 1 ? 'bow' : 'blade');
        else if (step.kind === 'damage') sound('attack');
        else if (step.kind === 'heal') sound(step.effect === 'shield' ? 'shield' : 'heal');
        else if (step.kind === 'interact') sound(step.effect === 'device' ? 'device' : 'select');
        else if (step.kind === 'move') sound('move');
      }
      if (progress >= 1) {
        elapsed.current = 0;
        setPlaying(current => current && current.index + 1 < current.steps.length ? { ...current, index: current.index + 1, progress: 0 } : null);
        return;
      }
      const nextBucket = Math.floor(elapsed.current / 24);
      if (nextBucket !== bucket) { bucket = nextBucket; setPlaying(current => current ? { ...current, progress } : current); }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [step, paused, fast, reduced]);
  const cue: PlaybackCue | null = step && playing ? { ...step, progress: playing.progress } : null;
  return { play, cancel, skip, busy: !!playing, cue, openingBattle: playing?.steps[0].before ?? actual, battle: cue ? (cue.progress >= cue.impact && cue.kind !== 'move' ? cue.after : cue.before) : actual };
}
