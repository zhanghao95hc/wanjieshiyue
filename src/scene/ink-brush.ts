import type { Point } from '../game/types';

export type Pen = CanvasRenderingContext2D;
export type Path = (t: number) => Point;
export const ivory = '#fff8d8', tau = Math.PI * 2;
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function glow(ctx: Pen, at: Point, r: number, color: string) {
  const wash = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
  wash.addColorStop(0, ivory);
  wash.addColorStop(.24, color + 'af');
  wash.addColorStop(1, color + '00');
  ctx.fillStyle = wash;
  ctx.fillRect(at.x - r, at.y - r, 2 * r, 2 * r);
}

// Draw the varying width on the path normal so a mirrored or vertical shot
// retains the same sharp ends as a horizontal one.
export function ribbon(ctx: Pen, path: Path, start: number, end: number, width: number, color: string) {
  if (start >= end) return;
  ctx.beginPath();
  for (const side of [1, -1]) {
    for (let i = 0; i <= 20; i++) {
      const t = side > 0 ? i / 20 : 1 - i / 20;
      const u = mix(start, end, t);
      const p = path(u), q = path(u + .001);
      const nx = p.y - q.y, ny = q.x - p.x;
      const w = side * width * Math.sin(t * Math.PI) * (.45 + t) / Math.max(.0001, Math.hypot(nx, ny));
      ctx.lineTo(p.x + nx * w, p.y + ny * w);
    }
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

export function glint(ctx: Pen, x: number, y: number, r: number, color: string) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8, w = i % 2 ? .21 : 1;
    ctx.lineTo(x + Math.cos(a) * r * w * .69, y + Math.sin(a) * r * w);
  }
  ctx.fillStyle = color;
  ctx.fill();
}
