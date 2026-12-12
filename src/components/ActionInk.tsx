import { useLayoutEffect, useRef } from 'react';
import { flatActionLayout, hasActionEffect } from '../game/action-effects';
import { BATTLEFIELDS } from '../game/battlefield';
import type { PlaybackCue } from '../game/playback';
import type { Battle } from '../game/types';
import { paintAction } from '../scene/action-ink';

export function FlatActionInk({ battle, cue, reduced }: { battle: Battle; cue: PlaybackCue | null; reduced?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = BATTLEFIELDS[battle.mission];
  const pad = 128;
  useLayoutEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!cue) return;
    const layout = flatActionLayout(battle, cue, false);
    if (!layout) return;
    ctx.save();
    ctx.translate(pad, pad);
    paintAction(ctx, layout);
    ctx.restore();
  }, [battle, cue]);
  if (reduced || !hasActionEffect(cue) || !['strike', 'heal', 'damage'].includes(cue.kind)) return null;
  return <canvas ref={ref} aria-hidden="true" className="action-ink" width={width + 2 * pad} height={height + 2 * pad}
    style={{ position: 'absolute', pointerEvents: 'none', zIndex: 72, left: `${-100 * pad / width}%`, top: `${-100 * pad / height}%`,
      width: `${100 + 200 * pad / width}%`, height: `${100 + 200 * pad / height}%` }} />;
}
