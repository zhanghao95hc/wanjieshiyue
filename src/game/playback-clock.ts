import { impactPause, releaseTime } from './motion';
import type { PlaybackStep } from './playback';

// Director milliseconds include the impact hold. Changing playback speed only
// changes future increments, so the same frame cannot be triggered twice.
export function playbackTick(step: PlaybackStep, elapsed: number, delta: number, fast: boolean, reduced: boolean) {
  const next = elapsed + Math.max(0, Math.min(64, delta)) * (fast ? 1.7 : 1);
  const contact = step.duration * step.impact;
  const hold = impactPause(step, reduced);
  const release = step.duration * releaseTime(step);
  const crossed = elapsed < contact && next >= contact;
  const frozen = crossed || (next >= contact && next < contact + hold);
  return {
    elapsed: next,
    progress: frozen ? step.impact : Math.min(1, (next < contact ? next : next - hold) / step.duration),
    release: !reduced && (step.kind === 'strike' || step.kind === 'heal') && elapsed < release && next >= release,
    contact: crossed,
  };
}
