import { useEffect, useRef } from 'react';
import { MISSION_INFO } from '../game/data';
import { backdropProjection, BATTLEFIELDS } from '../game/battlefield';
import type { MissionId } from '../game/types';

export function BoardBackdrop({ mission }: { mission: MissionId }) {
  const canvas = useRef<HTMLCanvasElement>(null), map = BATTLEFIELDS[mission];
  useEffect(() => {
    const element = canvas.current, context = element?.getContext('2d');
    if (!element || !context) return;
    element.dataset.ready = 'false';
    let cancelled = false;
    const painting = new Image();
    painting.onload = () => {
      if (cancelled) return;
      const { columns, rows } = backdropProjection(mission);
      context.clearRect(0, 0, map.width, map.height);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = 'high';
      // Every source region appears once, including the outer scenery. Adjacent
      // source seams meet at the same square-grid edge, with no texture repeats.
      for (let y = 0; y < rows.length - 1; y++) for (let x = 0; x < columns.length - 1; x++) {
        const left = columns[x], right = columns[x + 1], top = rows[y], bottom = rows[y + 1];
        context.drawImage(painting,
          left.source, top.source, right.source - left.source, bottom.source - top.source,
          left.destination, top.destination, right.destination - left.destination, bottom.destination - top.destination);
      }
      element.dataset.ready = 'true';
    };
    painting.src = MISSION_INFO[mission].image;
    return () => { cancelled = true; };
  }, [mission, map]);
  return <canvas ref={canvas} className="board-backdrop" width={map.width} height={map.height} aria-hidden="true" />;
}
