import { useCallback, useEffect, useRef, useState } from 'react';
import { buildPlayback } from '../game/playback';
import { directExchange, exchangeExit } from '../game/director';
import type { PlaybackCue, PlaybackStep } from '../game/playback';
import type { Battle, BattleAction } from '../game/types';
import { sound } from '../lib/audio';
import { playbackTick } from '../game/playback-clock';
import { usesProjectile } from '../game/motion';

export function useBattlePlayback(actual: Battle | null, paused: boolean, fast: boolean, reduced = false) {
  const [playing, setPlaying] = useState<{ steps: PlaybackStep[]; index: number; progress: number } | null>(null);
  const elapsed = useRef(0);
  const cancel = useCallback(() => { elapsed.current = 0; setPlaying(null); }, []);
  const play = useCallback((before: Battle, after: Battle, action: BattleAction) => {
    const events = buildPlayback(before, after, action);
    // Stay on the tactical board when motion is reduced. Compressing the
    // entire camera orbit into a fraction of a second can be disorienting.
    const steps = reduced ? events.map(step => ({ ...step, duration: step.kind === 'move' ? 180 : 420 }))
      : directExchange(events);
    elapsed.current = 0;
    setPlaying(steps.length ? { steps, index: 0, progress: 0 } : null);
  }, [reduced]);
  const skip = useCallback(() => {
    setPlaying(current => {
      if (!current) return null;
      const index = exchangeExit(current.steps, current.index);
      if (current.steps[current.index].kind === 'camera-out') return current;
      elapsed.current = 0;
      return index < current.steps.length ? { ...current, index, progress: 0 } : null;
    });
  }, []);
  const step = playing?.steps[playing.index];
  useEffect(() => {
    if (!step || paused) return;
    let frame = 0, last = performance.now();
    const actor = step.before.units.find(u => u.id === step.actor);
    const tick = (now: number) => {
      const time = playbackTick(step, elapsed.current, now - last, fast, reduced);
      last = now;
      elapsed.current = time.elapsed;
      if (time.release && actor) {
        sound(step.kind === 'heal' || actor.magic ? 'channel' : usesProjectile(actor, step.mode) ? 'bow' : 'swing');
      }
      if (time.contact) {
        if (step.kind === 'strike') sound(step.hit === false ? 'miss' : step.effect === 'fire' ? 'fire' : actor?.magic ? 'spell' : actor?.hero === 'zhao' || actor?.hero === 'brun' ? 'spear' : step.effect === 'arrow' ? 'attack' : 'blade');
        else if (step.kind === 'damage') sound('attack');
        else if (step.kind === 'heal') sound(step.effect === 'shield' ? 'shield' : 'heal');
        else if (step.kind === 'interact') sound(step.effect === 'device' ? 'device' : 'select');
        else if (step.kind === 'move') sound('move');
      }
      const { progress } = time;
      if (progress >= 1) {
        elapsed.current = 0;
        setPlaying(current => {
          if (!current || current.steps[current.index] !== step) return current;
          return current.index + 1 < current.steps.length ? { ...current, index: current.index + 1, progress: 0 } : null;
        });
        return;
      }
      setPlaying(current => current && current.steps[current.index] === step && current.progress !== progress
        ? { ...current, progress } : current);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [step, paused, fast, reduced]);
  const cue: PlaybackCue | null = step && playing ? { ...step, progress: playing.progress } : null;
  return { play, cancel, skip, busy: !!playing, cue, openingBattle: playing?.steps[0].before ?? actual, battle: cue ? (cue.progress >= cue.impact && cue.kind !== 'move' ? cue.after : cue.before) : actual };
}
