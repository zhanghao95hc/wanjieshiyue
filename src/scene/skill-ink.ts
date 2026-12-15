import type { CombatStyle } from '../game/combat-style';
import type { InkLayout } from '../game/action-effects';
import { cinematicEase as ease } from '../game/motion';
import { type Pen, type Path, glint, glow, ivory, ribbon, tau } from './ink-brush';

const { sin, cos, PI, max } = Math;
const polar = (a: number, r: number) => ({ x: r * cos(a), y: r * sin(a) });
const line = (x: number, y: number, dx: number, dy: number): Path => u => ({ x: x + dx * u, y: y + dy * u });

let pigments: HTMLImageElement | undefined;
export function prepareTechniqueArt() {
  if (typeof Image === 'undefined' || pigments && (!pigments.complete || pigments.naturalWidth)) return;
  pigments = new Image();
  pigments.src = '/assets/folio/technique-ink.webp';
}

// Transparent 3×3 detail sheet. Missing art must never block playback.
// Coordinates are relative to the same projected contact as the live strokes.
const cells = { ember: 0, blaze: 1, ice: 2, bolt: 3, wind: 4, leaf: 5, bloom: 6, plume: 7, dust: 8 };
function detail(c: Pen, cell: keyof typeof cells, x: number, y: number, w: number, h: number, opacity: number) {
  if (!pigments?.complete || !pigments.naturalWidth || opacity <= 0) return;
  const i = cells[cell], size = pigments.naturalWidth / 3;
  c.save();
  c.globalCompositeOperation = 'source-over';
  c.globalAlpha *= opacity;
  c.drawImage(pigments, i % 3 * size + 1, Math.floor(i / 3) * size + 1, size - 2, size - 2, x, y, w, h);
  c.restore();
}

// Draw in units of the recipient's projected height. A stroke has a coloured
// feather, saturated rim and hairline centre. No random numbers or timers.
function brush(c: Pen, curve: Path, width: number, s: CombatStyle, a = 0, b = 1) {
  ribbon(c, curve, a, b, width * 1.72, s.ink + '5e');
  ribbon(c, curve, a, b, width, s.ink + 'ea');
  ribbon(c, curve, a, b, width * .55, s.edge);
  ribbon(c, curve, a, b, width * .2, ivory);
}

function arc(c: Pen, r: number, ratio: number, color: string, width: number, from = 0, to = tau) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.ellipse(0, 0, r, r * ratio, 0, from, to);
  c.stroke();
}

function sigil(c: Pen, s: CombatStyle, t: number, size: number) {
  c.save();
  c.scale(size, size * .31);
  c.rotate(t * .94);
  arc(c, 1, 1, s.ink, .045);
  arc(c, 1, 1, ivory, .009);
  arc(c, .93, 1, s.edge, .011);
  arc(c, .59, 1, s.ink, .023);
  for (let i = 0; i < s.count; i++) {
    c.rotate(tau / s.count);
    if (s.motif === 'gates') {
      c.lineWidth = .043;
      c.strokeStyle = s.edge;
      c.beginPath();
      for (let j = 0; j < 3; j++) {
        const y = .66 + .088 * j;
        c.moveTo(-.17, y);
        if (i & (1 << j)) { c.lineTo(-.023, y); c.moveTo(.023, y); }
        c.lineTo(.17, y);
      }
      c.stroke();
    } else glint(c, 0, .77, .15, s.edge);
    const next = polar(PI / 2 + 2 * tau / s.count, .59);
    ribbon(c, line(0, .59, next.x, next.y - .59), 0, 1, .013, s.edge);
  }
  c.restore();
}

function arrow(c: Pen, path: Path, t: number, s: CombatStyle) {
  const p = path(t), q = path(t - .01);
  c.save();
  c.translate(p.x, p.y);
  c.rotate(Math.atan2(p.y - q.y, p.x - q.x));
  c.scale(Math.min(1, t * 5), Math.min(1, t * 5));
  ribbon(c, line(-.32, 0, .31, 0), 0, 1, .012, '#272237');
  ribbon(c, line(-.32, 0, .31, 0), 0, 1, .005, ivory);
  for (const d of [-1, 1]) {
    c.beginPath();
    c.moveTo(.026, 0); c.lineTo(-.066, d * .028); c.lineTo(-.042, 0);
    c.fillStyle = d > 0 ? s.ink : ivory; c.fill();
    for (let i = 0; i < 3; i++) {
      ribbon(c, line(-.21 - i * .023, 0, -.059, d * .035), 0, 1, .01, s.edge);
    }
  }
  c.restore();
}

// Transport is drawn even for a ground-targeted skill. The original root
// effect had no projectile in the shared six-cell atlas.
function flight(c: Pen, s: CombatStyle, fx: InkLayout, path: Path) {
  const { motif, count, ink } = s, t = fx.flight;
  if (t <= 0 || fx.age > .47 || fx.cue.hit === false && fx.age > 0) return;
  const contact = fx.cue.progress >= fx.cue.impact;
  const fade = ease(fx.age / .47);
  const arrows = motif === 'volley' || motif === 'feather';
  const spread = arrows || motif === 'fire';
  const slash = motif === 'crescent' || motif === 'cross';
  const n = spread || slash || motif === 'pierce' ? count : 1;
  const length = motif === 'pierce' || slash ? 1 : spread ? .53 : .69;
  c.save();
  c.globalAlpha = (1 - fade) * (fx.cue.hit === false ? .58 : 1);
  for (let i = 0; i < n; i++) {
    const d = i - (n - 1) / 2;
    // Outer arrows leave the string a little later but converge on the same hit.
    const head = arrows ? max(0, t - .062 * Math.abs(d) * sin(PI * t)) : t;
    const end = head + (contact ? (motif === 'pierce' ? .34 : slash ? .19 : 0) : 0);
    const start = max(0, head - length + fade * .65);
    const wake: Path = u => {
      const p = path(u), wave = sin(PI * u);
      const fire = motif === 'fire' ? .056 * sin(10 * u - t * 5.2 + i * 2) : 0;
      const bend = slash ? (.29 + d * .11) * (i % 2 && motif === 'cross' ? -1 : 1)
        : spread ? d * .115 : motif === 'pierce' ? d * .041 : .035 * sin(t * tau + i);
      return { x:p.x, y:p.y + wave * (bend + fire) };
    };
    brush(c, wake, spread ? .013 : slash ? .031 : n > 1 ? .012 : .019, s, start, end);
    if (!contact) {
      const p = wake(head);
      glow(c, p, spread ? .09 : .15, ink);
      if (arrows) {
        c.save();
        c.globalCompositeOperation = 'source-over';
        arrow(c, wake, head, s);
        c.restore();
      } else glint(c, p.x, p.y, spread ? .034 : .064, ivory);
    }
  }
  const p = path(t);
  if (motif === 'fire' && !contact) {
    const w = .74 * ease(t * 3);
    detail(c, 'ember', p.x - w * .85, p.y - .24, w, .48, s.accent === 'flame' ? .96 : .28);
  }
  if (s.accent === 'wind') {
    const w = (1.08 + fade * .31) * ease(t * 3);
    detail(c, 'wind', p.x - w * .86 + fade * .58, p.y - .37, w, .74, .98);
  }
  c.restore();
}

function lightning(c: Pen, s: CombatStyle, age: number) {
  const progress = ease((age + .22) / .22);
  if (progress === 0 || age > .57) return;
  c.globalAlpha *= 1 - ease(age / .57);
  if (age >= 0) detail(c, 'bolt', -.65, -1.71, 1.3, 1.84, .95);
  for (let i = 0; i < s.count; i++) {
    const branch = i - (s.count - 1) / 2;
    c.save();
    c.translate(branch * .11, 0);
    const points = Array.from({ length: 15 }, (_, j) => {
      const u = j / 14;
      return { x: (.12 + branch * .23) * (1 - u) + sin(35 * u + i * 13 + age * 2) * .093 * sin(PI * u),
        y: -1.55 * (1 - u) };
    });
    c.lineJoin = 'bevel';
    c.beginPath();
    points.slice(0, 1 + Math.ceil(14 * progress)).forEach(p => c.lineTo(p.x, p.y));
    for (const [w, color] of [[.065, s.ink + '40'], [.023, s.ink], [.012, s.edge], [.005, ivory]] as const) {
      c.lineWidth = w; c.strokeStyle = color; c.stroke();
    }
    for (const j of [7, 10]) {
      if (progress < j / 14) continue;
      const p = points[j], sign = j === 7 ? 1 : -1;
      brush(c, u => ({ x:p.x + sign * .24 * u, y:p.y + .32 * u + sin(u * 21) * .022 }), .007, s);
    }
    c.restore();
  }
}

// Low, wing-shaped ribbons and falling fragments leave faces legible.
function eruption(c: Pen, s: CombatStyle, age: number) {
  const { count, motif, ink, edge } = s;
  const t = ease((age + .05) / .38), life = 1 - ease((age - .28) / .62);
  c.globalAlpha *= life;
  if (motif === 'fracture' || motif === 'thunder') {
    for (let i = 0; i < 8; i++) {
      const p = polar(tau * i / 8 + .22, .25 + t * .46);
      brush(c, u => ({ x:p.x * u + .028 * sin(19 * u), y:p.y * u * .26 }), .011, s);
    }
    arc(c, .26 + .56 * t, .24, edge, .013 * life);
  }
  if (motif === 'fire' || motif === 'frost' || motif === 'fracture') {
    const fire = motif === 'fire', ice = motif === 'frost';
    const w = .63 + t * 1.02, h = (.23 + t * .85) * (fire ? 1 : ice ? .83 : .67);
    detail(c, fire ? 'blaze' : ice ? 'ice' : 'dust', -w / 2, -h * (fire ? .85 : ice ? .78 : .66),
      w, h, fire && s.accent !== 'flame' ? .36 : .98);
    const n = count;
    for (let i = 0; i < 3 * count; i++) {
      const u = (i * .618) % 1;
      const x = (i % 2 ? 1 : -1) * (.09 + (.13 + .71 * u) * t);
      const y = -(fire ? age * 1.16 : 3.3 * age * (1 - age)) * (.15 + .8 * ((i * .337) % 1));
      glint(c, x, y, .009 + .014 * u, i % 3 ? edge : ink);
    }
    for (let i = 0; i < n; i++) {
      const direction = i % 2 ? 1 : -1;
      const far = (i * 11 % 9) / 9;
      const w = .012 + far * .021, h = (.16 + (i * 7 % 11) * .037) * (.23 + .77 * t);
      const x = direction * (.07 + far * .48) * (.35 + .65 * t);
      c.save();
      c.translate(x, .084 * sin(i * 13));
      c.rotate(direction * (.15 + .44 * far));
      if (motif === 'fire') {
        const flame: Path = u => ({ x: .062 * sin(u * 8 + age * 12 + i) * u, y: -h * u });
        brush(c, flame, w * life * .8, s);
        const tip = flame(1);
        glint(c, tip.x, tip.y - .22 * age, .02, edge);
      } else {
        const height = motif === 'frost' ? h : h * .5;
        c.beginPath(); c.moveTo(-w, 0); c.lineTo(-w * .7, -height * .64);
        c.lineTo(w * .42, -height); c.lineTo(w, -height * .63); c.lineTo(w, 0);
        c.fillStyle = ink + 'c4'; c.fill();
        c.lineWidth = .005; c.strokeStyle = edge; c.stroke();
        ribbon(c, line(0, 0, w * .42, -height), 0, 1, w * .45, ivory);
      }
      c.restore();
    }
  }
}

function sanctuary(c: Pen, s: CombatStyle, t: number) {
  const { motif, ink, edge, count } = s;
  if (motif === 'prism' || motif === 'rampart') {
    const split = motif === 'prism', n = count;
    const w = split ? .39 : .32;
    c.translate(0, -.4);
    for (let i = 0; i < n; i++) {
      const angle = i * tau / n + t * 1.7;
      const x = .4 * cos(angle), y = .12 * sin(angle);
      c.save();
      c.translate(x, y);
      c.scale(.33 + .61 * Math.abs(sin(angle)), .45 + .55 * ease(t * 3));
      c.beginPath();
      c.moveTo(-w / 2, -.2); c.lineTo(0, split ? -.36 : -.27); c.lineTo(w / 2, -.2);
      c.lineTo(w / 2, .14); c.lineTo(0, .32); c.lineTo(-w / 2, .14); c.closePath();
      const glass = c.createLinearGradient(-w / 2, -.15, w / 2, .28);
      glass.addColorStop(0, ink + '78'); glass.addColorStop(.46, edge + '17');
      glass.addColorStop(.52, edge + '73'); glass.addColorStop(1, ink + '42');
      c.fillStyle = glass; c.fill(); c.lineWidth = .007; c.strokeStyle = edge; c.stroke();
      glint(c, 0, -.04, .1, ivory);
      c.restore();
    }
  } else if (motif === 'lotus' || motif === 'wings' || motif === 'feather') {
    for (const side of [1, -1]) {
      c.save(); c.scale(side, 1);
      const fan = ease(t * 2.2);
      if (motif === 'lotus') detail(c, 'bloom', .04, -.37 - .36 * fan, .6, .68, .93);
      else detail(c, 'plume', .035, -.55 - .48 * fan, .45 + .45 * fan, .51 + .49 * fan, .95);
      for (let i = 0; i < count; i++) {
        const f = i / count;
        const x = (motif === 'lotus' ? .48 : .83) * (.55 + fan * .45) * (1 - f * .44);
        const y = (motif === 'lotus' ? .56 : .92) * (.52 + fan * .48) * (1 - f * .83);
        const edgePath: Path = u => ({ x:.095 + x * u, y:-y * u + .12 * sin(u * PI) - .06 });
        brush(c, edgePath, .012 + .006 * sin(f * PI), s);
      }
      c.restore();
    }
  } else if (motif === 'song' || motif === 'rain') {
    for (let i = 0; i < count; i++) {
      const p = (t + i * .314) % 1, x = cos(i * 2.4) * .46;
      if (motif === 'song') {
        const wave: Path = u => ({ x:u * 1.24 - .62, y:-.52 + .06 * i + .08 * sin(u * tau + 5 * t) });
        const q = wave(p);
        ribbon(c, wave, 0, 1, .005, edge);
        glint(c, q.x, q.y, .056, ivory);
        ribbon(c, line(q.x + .019, q.y, 0, -.116), 0, 1, .008, edge);
      } else {
        const y = -1.05 + p;
        brush(c, line(x, y, -.045, .16), .009, s);
        glint(c, x - .045, y + .16, .026, edge);
      }
    }
  }
}

function bind(c: Pen, s: CombatStyle, t: number) {
  const { motif, count, edge, ink } = s;
  if (motif === 'gates' || motif === 'stars') {
    sigil(c, s, t, .21 + .45 * ease(t * 2.4));
    const dots = [];
    for (let i = 0; i < count; i++) {
      const a = tau * i / count + t * .94;
      const x = .51 * cos(a), y = .16 * sin(a);
      if (motif === 'gates') {
        const lift = (.32 + .36 * cos(a) ** 2) * ease(t * 2.5);
        const at = { x, y:y - lift };
        brush(c, line(x, y, 0, -lift), .014, s);
        glow(c, at, .09, ink); glint(c, x, at.y, .051, ivory);
      } else {
        const p = { x:x * .95, y:-.51 + sin(a) * .42 };
        dots.push(p);
        glow(c, p, .11, ink); glint(c, p.x, p.y, .055, ivory);
      }
    }
    if (dots.length) {
      c.beginPath();
      for (let i = 0; i < count; i++) {
        const p = dots[(i * 2) % count];
        c.lineTo(p.x, p.y);
      }
      c.closePath(); c.lineWidth = .004; c.strokeStyle = edge; c.stroke();
    }
  } else if (motif === 'vine' || motif === 'cord') {
    const height = .67 * ease(t * 2.6);
    for (const d of [-1, 1]) {
      const curve: Path = u => ({ x: d * (.44 - .23 * u) * cos(u * PI * count + t * 2),
        y:-u * height + .054 * sin(u * tau * 2 + t) });
      brush(c, curve, .019, s);
      for (let i = 1; i < 12; i++) {
        const p = curve(i / 12);
        if (motif === 'vine') ribbon(c, line(p.x, p.y, d * .093, -.09), 0, 1, .027, edge);
        else glint(c, p.x, p.y, .021, ivory);
      }
    }
  } else if (motif === 'rings' || motif === 'vortex' || motif === 'tide') {
    for (let i = 0; i < count; i++) {
      const rotation = tau * i / count + 3 * t, r = .21 + .42 * ease(t * 2);
      const path: Path = u => {
        const a = rotation + u * PI * 1.35;
        const wave = motif === 'tide' ? .12 * sin(a * 3 + t * 8) : 0;
        return { x:cos(a) * r * (.71 + .29 * u), y:-i * .116 + sin(a) * r * .27 + wave - .08 * u };
      };
      brush(c, path, motif === 'rings' ? .012 : .028, s);
      const p = path(.95);
      glint(c, p.x, p.y, .046, ivory);
    }
  }
}

export function paintTechnique(c: Pen, fx: InkLayout, s: CombatStyle) {
  const { cue, centre, side, to, hand, age, release } = fx;
  const h = to.height, { motif, edge } = s;
  if (h < 1) return;
  const time = cue.progress, contact = time >= cue.impact;
  if (contact && cue.hit === false) return;
  const path: Path = t => {
    const p = fx.path(t);
    return { x:side * (p.x - centre.x) / h, y:(p.y - centre.y) / h };
  };
  c.translate(centre.x, centre.y);
  c.scale(h * side, h);
  c.globalCompositeOperation = 'lighter';
  if (time < release) {
    const t = time / release;
    c.save();
    c.translate(side * (hand.x - centre.x) / h, (hand.y - centre.y) / h);
    c.rotate(t * 1.35);
    c.globalAlpha = ease(t * 3) * .74;
    for (let i = 0; i < s.count; i++) {
      c.rotate(tau / s.count);
      const r = .08 + (1 - t) * .31;
      ribbon(c, u => polar(1.1 * u, r * (1 - .51 * u)), 0, 1, .013, edge);
      glint(c, r, 0, .028, ivory);
    }
    c.restore();
  }
  if (cue.actor !== cue.target && motif !== 'thunder') flight(c, s, fx, path);
  if (motif === 'thunder') {
    c.save();
    lightning(c, s, contact ? age : (time - cue.impact) / (1 - cue.impact));
    c.restore();
  }
  if (contact && (motif === 'pierce' || motif === 'cross' || motif === 'crescent')) {
    c.save();
    c.globalAlpha = 1 - ease(age / .66);
    const r = .54 + age * .43;
    if (s.accent === 'leaves') {
      detail(c, 'leaf', -.72 + .4 * age, -.65, 1.13, 1.25, .94);
    }
    if (motif === 'pierce') {
      brush(c, line(-.55 + age, 0, 1.22, -.045), .021, s);
      c.translate(.06 + .51 * age, 0);
      arc(c, r * .14, 3.8, edge, .007, -.6 * PI, .39 * PI);
    } else for (let i = 0; i < s.count; i++) {
      if (motif === 'cross') {
        c.rotate(PI / s.count);
        brush(c, line(-r, -.38, 2 * r, .76), .024, s);
      } else {
        brush(c, u => {
          const a = (u - .53) * PI * 1.19;
          return { x: r * (cos(a) - .52) - i * .095, y:r * sin(a) * .85 + i * .066 };
        }, .033, s);
      }
    }
    c.restore();
  }
  c.translate(0, (to.y - centre.y) / h);
  if (contact) {
    c.save();
    eruption(c, s, age);
    c.restore();
  }
  // Ground patterns can telegraph before contact, but a miss can never
  // show an enclosure around the dodging unit or a completed glyph.
  if (cue.hit === false || !contact && time < release) return;
  const t = fx.flight * .44 + age * .56;
  if (t <= 0 || t >= 1) return;
  c.globalAlpha = .85 * ease(t * 3) * (1 - ease((t - .62) / .38));
  if (fx.support) {
    c.save();
    sigil(c, s, t, .54);
    c.restore();
    for (let i = 0; i < 15; i++) {
      const u = (t + i * .217) % 1;
      glint(c, .44 * cos(i * 2.4 + t), -u, .026 * sin(u * PI), i % 2 ? edge : ivory);
    }
  }
  bind(c, s, t);
  sanctuary(c, s, t);
}
