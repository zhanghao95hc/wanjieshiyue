// Register the original 6x4 and 4x5 sheets. Run from the project root.
// PLAYWRIGHT_PATH may point to an external Playwright installation.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const targets = ['lan', 'harry', 'zhao', 'natasha', 'nezha', 'brun', 'bandit', 'archer', 'mage'];
const selected = process.argv.slice(2);
if (selected.some((s) => !targets.includes(s))) throw Error('Expected actor ids only');
const root = 'public/assets';
const flatManifest = 'docs/design/animation-assets.json',
  spatialManifest = root + '/spatial/registration.json';
const load = (path) => JSON.parse(readFileSync(path, 'utf8'));
const flat = load(flatManifest),
  spatial = load(spatialManifest);

// Only these poses touch their neighbour in the source PNG. Each seam is a
// polyline of [source y, x at that scanline], at the contact, not the grid.
// Never make an unconditional cut across a row, even if a pose spans two rows.
const seams = {
  'spatial/lan': {
    10: [
      [603, 953],
      [614, 947],
      [626, 944],
      [645, 935],
      [660, 890],
      [690, 855],
    ],
  },
  'animations/brun': {
    9: [
      [313, 1067],
      [328, 1083],
      [340, 1094],
      [344, 1086],
      [363, 1057],
      [385, 1048],
      [405, 1030],
      [420, 1025],
      [472, 1023],
    ],
  },
  'animations/zhao': {
    8: [
      [360, 783],
      [398, 790],
      [412, 807],
      [422, 812],
      [437, 834],
      [440, 807],
      [450, 792],
    ],
  },
  'animations/bandit': {
    14: [
      [646, 755],
      [670, 755],
      [694, 775],
      [709, 780],
      [724, 788],
      [743, 784],
    ],
    15: [
      [632, 1042],
      [672, 1061],
      [697, 1078],
      [710, 1079],
      [728, 1069],
      [734, 1071],
      [741, 1100],
    ],
  },
  'animations/mage': {
    22: [
      [908, 1240],
      [965, 1248],
      [965.9, 1280],
      [967, 1312],
      [970, 1350],
      [990, 1350],
    ],
  },
};
// Detached accents that fall inside a different nominal column or row.
const accents = {
  'animations/archer': [
    [977, 330, 9],
    [985, 587, 15],
  ],
  'animations/natasha': [
    [932, 524, 15],
    [1011, 336, 9],
    [1084, 587, 15],
  ],
  'animations/mage': [
    [281, 527, 13],
    [375, 520, 13],
    [1029, 528, 15],
    [1503, 586, 17],
    [800, 521, 15],
    [1005, 652, 15],
  ],
  'spatial/archer': [
    [811, 849, 14],
    [727, 873, 14],
    [680, 855, 14],
    [778, 842, 14],
    [768, 871, 14],
    [620, 865, 14],
    [837, 1024, 14],
    [195, 852, 12],
    [509, 907, 13],
  ],
  'spatial/mage': [
    [304, 872, 13],
    [252, 849, 12],
    [884, 857, 14],
  ],
  'spatial/brun': [
    [428, 1144, 17],
    [745, 885, 14],
  ],
};

// This function runs in an isolated canvas. Use high opacity for the two
// sheets with overlapping magical glows, then grow into antialiasing below.
async function register({ source, name, spatial, seams, accents, turn }) {
  const crop = (w, h) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    return ctx;
  };
  const im = new Image();
  im.src = source;
  await im.decode();
  const w = im.naturalWidth,
    h = im.naturalHeight,
    size = w * h;
  const cols = spatial ? 4 : 6,
    rows = spatial ? 5 : 4,
    count = cols * rows;
  const ctx = crop(w, h);
  ctx.drawImage(im, 0, 0);
  const data = ctx.getImageData(0, 0, w, h).data;
  const cutoff = name === 'spatial/brun' || name === 'animations/mage' ? 128 : 40;
  const queue = new Int32Array(size),
    labels = new Int32Array(size);
  const parts = [];
  function neighbors(p, visit) {
    const x = p % w,
      y = (p / w) | 0;
    for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++)
      for (let i = Math.max(0, x - 1); i <= Math.min(x + 1, w - 1); i++) visit(j * w + i);
  }
  for (let start = 0; start < size; start++) {
    if (labels[start] || data[start * 4 + 3] < cutoff) continue;
    const key = parts.length + 1;
    labels[start] = key;
    queue[0] = start;
    let n = 1,
      l = w,
      r = 0,
      t = h,
      b = 0;
    for (let i = 0; i < n; i++) {
      const p = queue[i],
        x = p % w,
        y = (p / w) | 0;
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
      neighbors(p, (j) => {
        if (!labels[j] && data[j * 4 + 3] >= cutoff) {
          labels[j] = key;
          queue[n++] = j;
        }
      });
    }
    parts.push({ key, l, r, t, b, n, row: Math.floor(((t + b) * rows) / (2 * h)) });
  }
  const bodies = parts.filter((p) => p.n > 5000).sort((a, b) => a.row - b.row || a.l - b.l);
  const index = new Map();
  let next = 0;
  for (const p of bodies) {
    if (p.row !== Math.floor(next / cols)) throw Error(name + ' unexpected source row at ' + next);
    const first = next;
    while (seams[next]) next++;
    index.set(p.key, { first, last: next++ });
  }
  if (next !== count) throw Error(name + ' expected ' + count + ' poses, got ' + next);
  for (const part of parts) {
    if (index.has(part.key) || part.n < 28) continue;
    let id = accents.find(([x, y]) => part.l === x && part.t === y)?.[2];
    if (id === undefined) {
      const x = (part.l + part.r) / 2,
        y = (part.t + part.b) / 2;
      const nearest = bodies
        .map((p) => ({ p, dist: Math.hypot(Math.max(p.l - x, 0, x - p.r), Math.max(p.t - y, 0, y - p.b)) }))
        .sort((a, b) => a.dist - b.dist)[0];
      if (nearest.dist > 40) continue;
      id = index.get(nearest.p.key).first;
    }
    index.set(part.key, { first: id, last: id });
  }
  function boundary(line, y) {
    for (let k = 1; k < line.length; k++)
      if (y < line[k][0]) {
        const [y0, x0] = line[k - 1],
          [y1, x1] = line[k];
        return x0 + ((x1 - x0) * Math.max(0, y - y0)) / (y1 - y0);
      }
    return line.at(-1)[1];
  }
  const owner = new Uint8Array(size);
  let end = 0;
  for (let p = 0; p < size; p++) {
    const cluster = index.get(labels[p]);
    if (!cluster) continue;
    let id = cluster.first;
    while (id < cluster.last && p % w >= boundary(seams[id], (p / w) | 0)) id++;
    owner[p] = id + 1;
    queue[end++] = p;
  }
  // A multi-source expansion keeps translucent borders and trails with the
  // closest connected figure. The owner of a solid pixel can never change.
  for (let i = 0; i < end; i++) {
    const p = queue[i];
    neighbors(p, (j) => {
      if (!owner[j] && data[j * 4 + 3] >= 5) {
        owner[j] = owner[p];
        queue[end++] = j;
      }
    });
  }
  // A contact in the original row crosses both boots, so slots 15/16 use
  // the two separately illustrated cels. Keep only the tip in slot 14.
  if (turn)
    for (let y = 704; y <= 734; y++) {
      const end = boundary(
        [
          [704, 759],
          [717, 795],
          [721, 813],
          [725, 834],
          [727, 829],
          [731, 807],
          [732, 776],
        ],
        y,
      );
      for (let x = 750; x < 836; x++)
        if (owner[y * w + x] === 15 || owner[y * w + x] === 16) owner[y * w + x] = x < end ? 15 : 16;
    }
  const replacement = turn ? new Image() : null;
  if (replacement) {
    replacement.src = turn;
    await replacement.decode();
    if (replacement.width !== 1774 || replacement.height !== 887)
      throw Error('Unexpected replacement dimensions');
  }
  const rects = Array.from({ length: count }, () => ({ l: w, t: h, r: 0, b: 0, n: 0 }));
  for (let p = 0; p < size; p++) {
    if (!owner[p]) continue;
    const a = rects[owner[p] - 1],
      x = p % w,
      y = (p / w) | 0;
    a.l = Math.min(a.l, x);
    a.t = Math.min(a.t, y);
    a.r = Math.max(a.r, x);
    a.b = Math.max(a.b, y);
    a.n++;
  }
  const heights = rects.map((a) => a.b - a.t + 1);
  const standing = heights.filter((_, i) => i <= 8 || i === 12 || i === 16).sort((a, b) => a - b);
  const scale = spatial ? Math.min(370 / standing[5], 446 / Math.max(...heights)) : 0.75;
  const widest = Math.max(...rects.map((a) => Math.round((a.r - a.l + 1) * scale)));
  const fw = spatial
    ? Math.max(
        name === 'spatial/zhao' || name === 'spatial/bandit' ? 576 : 512,
        32 * Math.ceil((widest + 24) / 32),
      )
    : 384;
  const fh = spatial ? 512 : 384,
    feet = spatial ? 460 : 336;
  const atlas = crop(fw * cols, fh * rows);
  const records = [];
  for (const [i, r] of rects.entries()) {
    if (replacement && (i === 15 || i === 16)) {
      // Scale both cels together; the forward lunge sits lower than the turn.
      const [sx, sy, sw, sh, cx] = i === 15 ? [20, 209, 985, 530, 208] : [1008, 128, 751, 612, 182];
      const dw = Math.round(sw * 0.279),
        dh = Math.round(sh * 0.279);
      const left = cx - Math.round(dw / 2),
        top = feet - dh;
      atlas.drawImage(
        replacement,
        sx,
        sy,
        sw,
        sh,
        (i % cols) * fw + left,
        Math.floor(i / cols) * fh + top,
        dw,
        dh,
      );
      records.push({ frame: i, bounds: [left, top, dw, dh] });
      continue;
    }
    const sw = r.r - r.l + 1,
      sh = r.b - r.t + 1;
    if (r.n < 4500 || sh < (spatial ? 115 : 60) || sw > w * 0.48)
      throw Error(name + ' irregular pose ' + i + ' ' + JSON.stringify(r));
    const cut = ctx.getImageData(r.l, r.t, sw, sh),
      local = crop(sw, sh);
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) {
        if (owner[(r.t + y) * w + x + r.l] !== i + 1) cut.data[4 * (y * sw + x) + 3] = 0;
      }
    local.putImageData(cut, 0, 0);
    const dw = Math.round(sw * scale),
      dh = Math.round(sh * scale);
    const center = (((i % cols) + 0.5) * w) / cols;
    const left = spatial
      ? Math.round((fw - dw) / 2)
      : Math.max(10, Math.min(fw - dw - 10, Math.round(fw / 2 + (r.l - center) * scale)));
    const top = feet - dh;
    if (top < 10 || left < 9 || left + dw > fw - 9) throw Error(name + ' insufficient padding on ' + i);
    atlas.drawImage(local.canvas, (i % cols) * fw + left, Math.floor(i / cols) * fh + top, dw, dh);
    records.push({ frame: i, bounds: [left, top, dw, dh] });
  }
  return { fw, fh, feet, records, webp: atlas.canvas.toDataURL('image/webp', 0.966).split(',')[1] };
}
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
const pending = [];
try {
  const page = await browser.newPage();
  for (const dir of ['spatial', 'animations']) {
    for (const id of targets) {
      if (selected.length && !selected.includes(id)) continue;
      const name = dir + '/' + id;
      const source =
        'data:image/png;base64,' + readFileSync(join(root, dir, 'source', id + '.png')).toString('base64');
      const turn =
        name === 'animations/bandit'
          ? 'data:image/png;base64,' + readFileSync('art/actors-v121/bandit-turn.png').toString('base64')
          : null;
      const { fw, fh, feet, records, webp } = await page.evaluate(register, {
        source,
        name,
        turn,
        spatial: dir === 'spatial',
        seams: seams[name] ?? {},
        accents: accents[name] ?? [],
      });
      if (dir === 'spatial')
        spatial[id] = {
          columns: 4,
          rows: 5,
          frameSize: fh,
          feet,
          bodyHeight: 370,
          frames: records,
          ...(fw === fh ? {} : { frameWidth: fw }),
        };
      else flat[id].bounds = records.map(({ bounds: [x, y, w, h] }) => [x, y, x + w, y + h]);
      console.log(name, fw + 'x' + fh, records.length);
      pending.push({ path: join(root, name + '.webp'), data: Buffer.from(webp, 'base64') });
    }
  }
} finally {
  await browser.close();
}
const save = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
for (const { path, data } of pending) writeFileSync(path, data);
save(flatManifest, flat);
save(spatialManifest, spatial);
