import { cinematicEase, saturate } from '../game/motion';
import type { InkAnchor, InkLayout } from '../game/action-effects';
import type { Point } from '../game/types';

type Pen = CanvasRenderingContext2D;
type Path = (t: number) => Point;
const palette = {
  slash: '#ffd181', arrow: '#ffb95e', fire: '#ff7038', disarm: '#ff5574',
  arcane: '#78bbff', root: '#c997ff', shield: '#94d6ff', heal: '#72ffbd',
  potion: '#c1ff8f', loot: '#ffca58', portal: '#97b8ff', device: '#97ffdb',
};
const ivory = '#fff8d8', tau = Math.PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function glow(ctx: Pen, at: Point, r: number, color: string) {
  const wash = ctx.createRadialGradient(at.x, at.y, 0, at.x, at.y, r);
  wash.addColorStop(0, ivory);
  wash.addColorStop(.24, color + 'af');
  wash.addColorStop(1, color + '00');
  ctx.fillStyle = wash;
  ctx.fillRect(at.x - r, at.y - r, 2 * r, 2 * r);
}

// Draw the varying width on the path normal so a mirrored or vertical shot
// retains the same sharp ends as a horizontal one.
function ribbon(ctx: Pen, path: Path, start: number, end: number, width: number, color: string) {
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

function glint(ctx: Pen, x: number, y: number, r: number, color: string) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8, w = i % 2 ? .21 : 1;
    ctx.lineTo(x + Math.cos(a) * r * w * .69, y + Math.sin(a) * r * w);
  }
  ctx.fillStyle = color;
  ctx.fill();
}

function seal(ctx: Pen, anchor: InkAnchor, t: number, color: string) {
  const r = anchor.height * (.19 + .24 * cinematicEase(t * 2.3));
  ctx.save();
  ctx.translate(anchor.x, anchor.y - r * .05);
  ctx.globalAlpha *= .85 * Math.sin(t * Math.PI);
  ctx.scale(1, .29);
  glow(ctx, { x: 0, y: 0 }, r * 1.23, color);
  ctx.rotate(t * .84);
  for (const scale of [1, .88, .64]) {
    ctx.beginPath();
    ctx.arc(0, 0, r * scale, 0, tau);
    ctx.lineWidth = Math.max(1.5, r * (scale === 1 ? .025 : .012));
    ctx.strokeStyle = scale === .88 ? color : ivory;
    ctx.stroke();
  }
  for (let i = 0; i < 12; i++) {
    ctx.rotate(tau / 12);
    glint(ctx, 0, r * .76, r * (i % 3 ? .075 : .18), ivory);
  }
  ctx.restore();
}

function chargeLight(ctx: Pen, fx: InkLayout, color: string) {
  const { cue, from, hand, ground, projectile, release } = fx;
  const t = saturate(cue.progress / (release + .09)), r = from.height;
  if (!t || t >= 1) return;
  const bright = Math.sin(t * Math.PI);
  const magic = fx.support || ground || (projectile && cue.effect !== 'arrow');
  if (magic) seal(ctx, from, t, color);
  ctx.globalAlpha = bright;
  glow(ctx, hand, r * (magic ? .17 : .088), color);
  glint(ctx, hand.x, hand.y, r * .075, ivory);
  if (!magic) return;
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4 + t * 1.8, orbit = r * (.018 + (1 - t) * (.22 + .04 * (i % 3)));
    glint(ctx, hand.x + orbit * Math.cos(a), hand.y + orbit * Math.sin(a), r * .021, i % 2 ? color : ivory);
  }
}

function sweep(ctx: Pen, fx: InkLayout, color: string) {
  const { hand, centre, cue, side, release, thrust } = fx;
  const t = (cue.progress - release) / (cue.impact - release);
  if (t < 0 || fx.age > .38) return;
  const h = fx.to.height, end = saturate(t * .9 + .1), start = cinematicEase(fx.age / .38);
  const vertical = Math.abs(centre.x - hand.x) < Math.abs(centre.y - hand.y);
  const arc = (u: number) => {
    const bend = (thrust ? .035 : .95) * h * u * (1 - u);
    return { x: mix(hand.x, centre.x, u * 1.08) + side * (vertical ? bend : 0),
      y: mix(hand.y, centre.y, u * 1.08) + (vertical ? 0 : bend) };
  };
  ctx.globalAlpha = (1 - start) * (cue.hit === false ? .48 : .86);
  ribbon(ctx, arc, start, end, h * (thrust ? .025 : .056), color + '91');
  ribbon(ctx, arc, start, end, h * (thrust ? .008 : .018), ivory);
  ctx.translate(0, h * .046);
  ribbon(ctx, arc, start, end * .92, h * .005, color);
}

function sparks(ctx: Pen, fx: InkLayout, color: string) {
  const { age, cue, centre, side } = fx;
  const big = cue.critical, h = fx.to.height, t = saturate(age / .87);
  if (t >= 1) return;
  ctx.translate(centre.x, centre.y);
  ctx.globalAlpha = .86 * (1 - cinematicEase(t / .65));
  glow(ctx, { x: 0, y: 0 }, h * (big ? .48 : .26), color);
  // Short, directional fragments travel ballistically and extinguish in place.
  const count = big ? 27 : 15;
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996 - .43;
    const speed = (.36 + (i * 7 % 11) * .048) * (big ? 1.28 : 1);
    const life = saturate(t * (1 + (i % 4) * .16));
    if (life >= 1) continue;
    const travel = .08 + speed * life * (2 - life);
    const x = side * (Math.cos(angle) * travel + life * .14);
    const y = Math.sin(angle) * travel * .63 + .37 * life * life - life * .18;
    ctx.save();
    ctx.translate(x * h, y * h);
    ctx.rotate(Math.atan2(Math.sin(angle) * .63 + life * .37, side * Math.cos(angle)));
    ctx.globalAlpha = 1 - life;
    const length = h * (1 - life) * (big ? .23 : .135) * speed;
    ctx.beginPath();
    ctx.moveTo(-length, 0);
    ctx.lineTo(length * .19, -length * .068);
    ctx.lineTo(length * .4, 0);
    ctx.lineTo(length * .19, length * .068);
    ctx.fillStyle = i % 3 ? ivory : color;
    ctx.fill();
    ctx.restore();
  }
}

function risingLights(ctx: Pen, fx: InkLayout, color: string) {
  const { cue, to, age } = fx, h = to.height;
  const t = saturate((cue.progress - .24) / .76);
  seal(ctx, to, t, color);
  for (let i = 0; i < 15; i++) {
    const u = saturate((t - (i % 5) * .075) * 1.43);
    if (!u || u >= 1) continue;
    const a = i * 2.4 + u * 1.44;
    const x = to.x + Math.cos(a) * h * .38, y = to.y - h * u * (.62 + .11 * (i % 4));
    ctx.globalAlpha = Math.sin(u * Math.PI);
    glint(ctx, x, y, h * (.017 + .014 * Math.sin(u * Math.PI)), i % 3 ? ivory : color);
  }
  if (cue.effect !== 'shield' || cue.progress < cue.impact) return;
  ctx.globalAlpha = .83 * (1 - age);
  ctx.beginPath();
  ctx.arc(fx.centre.x, fx.centre.y, h * (.35 + .11 * cinematicEase(age * 3)), -.56, 3.7);
  ctx.lineWidth = Math.max(1, h * .005);
  ctx.strokeStyle = ivory;
  ctx.stroke();
}

export function paintAction(ctx: Pen, fx: InkLayout) {
  if (fx.reduced || !fx.cue.effect || !(fx.strike || fx.support || fx.cue.kind === 'damage')) return;
  const { cue, projectile, flight, age, centre, to, ground } = fx, h = to.height;
  const color = cue.critical ? '#ffad46' : palette[fx.cue.effect];
  ctx.save();
  if ((fx.strike || fx.support) && cue.effect !== 'potion') {
    ctx.save();
    chargeLight(ctx, fx, color);
    ctx.restore();
  }
  if (fx.support || ground && cue.hit !== false) {
    risingLights(ctx, fx, color);
  } else if (fx.strike && projectile) {
    ctx.globalAlpha = 1 - cinematicEase(age / .26);
    const start = Math.max(0, flight - .62 + age * 2.5);
    ribbon(ctx, fx.path, start, flight, .026 * h, color + '86');
    ribbon(ctx, fx.path, start, flight, .006 * h, ivory);
    if (flight > 0 && flight < 1) glow(ctx, fx.path(flight), h * .106, color);
  } else if (fx.strike && !ground) {
    ctx.save();
    sweep(ctx, fx, color);
    ctx.restore();
  }
  if (!fx.support && cue.progress >= cue.impact) {
    if (cue.hit !== false) sparks(ctx, fx, color);
    else {
      ctx.globalAlpha = .74 * (1 - cinematicEase(age / .48));
      for (let i = -1; i <= 1; i++) {
        ribbon(ctx, u => ({ x: centre.x + fx.side * (u - .44) * h, y: centre.y + h * (i * .068 - .12 * u) }),
          age * 2, .86 + age, h * .005, '#c5edff');
      }
    }
  }
  ctx.restore();
}
