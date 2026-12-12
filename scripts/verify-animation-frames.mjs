// Validate decoded production sprites (public, dist or an unpacked www directory).
// Optional local dependency: Playwright with Edge, or set BROWSER_CHANNEL.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { strict as assert } from 'node:assert';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const assets = join(process.argv[2] || 'public', 'assets');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const spatial = read(join(assets, 'spatial/registration.json'));
const flat = read('docs/design/animation-assets.json');
const sheets = [];
for (const [id, reg] of Object.entries(spatial)) {
  assert.equal(reg.feet, 460);
  sheets.push({ dir: 'spatial', id, cols: 4, rows: 5, w: reg.frameWidth ?? 512, h: 512, feet: 460 });
}
for (const [id, reg] of Object.entries(flat)) {
  sheets.push({
    dir: 'animations',
    id,
    cols: reg.cols,
    rows: reg.rows,
    w: reg.frameSize,
    h: reg.frameSize,
    feet: reg.feet,
  });
}
for (const dir of ['expedition', 'actors-v10', 'actors-v11', 'actors-v12']) {
  const ids =
    dir === 'expedition'
      ? ['liang', 'hermione', 'eve']
      : Object.keys(read('art/' + dir + '/registration.json'));
  for (const id of ids) sheets.push({ dir, id, cols: 4, rows: 2, w: 384, h: 384, feet: 346 });
}

// Highest opaque rows reviewed at the original action scale, indexed from zero.
// A transparent gutter by itself cannot detect a head lost before packing.
const limits = {
  mage: { 8: 139, 9: 90, 12: 77, 13: 64, 14: 82, 15: 81, 16: 66, 17: 90, 19: 82 },
  nezha: { 9: 112, 12: 94, 13: 83, 14: 74, 15: 89, 16: 76, 17: 100, 19: 82 },
  natasha: { 16: 87, 17: 91 },
  harry: { 7: 92, 8: 93, 9: 101, 10: 103, 11: 95, 16: 106, 17: 122 },
  archer: { 10: 85, 16: 105 },
  brun: { 9: 93, 12: 47, 13: 46, 16: 79, 19: 110 },
  lan: { 13: 36 },
};
async function inspect({ source, frame }) {
  const img = new Image();
  img.src = source;
  await img.decode();
  const { w, h, cols, rows, dir, id, feet } = frame;
  if (img.width !== w * cols || img.height !== h * rows)
    throw Error('wrong dimensions ' + img.width + 'x' + img.height);
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const frames = [];
  const effect = id.startsWith('fx-');
  for (let i = 0; i < rows * cols; i++) {
    const { data } = ctx.getImageData((i % cols) * w, Math.floor(i / cols) * h, w, h);
    let margin = w,
      foot = 0,
      area = 0,
      top = h,
      run = 0,
      silhouette = 0;
    let hash = 2166136261;
    for (let y = 0; y < h; y++) {
      let width = 0;
      for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3];
        hash = Math.imul(hash ^ a, 16777619);
        if (a) {
          margin = Math.min(margin, x, y, w - 1 - x, h - 1 - y);
          foot = y + 1;
        }
        if (a < 65) {
          width = 0;
          continue;
        }
        if (y < top) top = y;
        area++;
        width++;
        if (y - top < 3) run = Math.max(run, width);
        if (y - top < 20) silhouette++;
      }
    }
    const guard = effect ? 16 : dir === 'spatial' ? 10 : 5;
    if (margin < guard || area < 65) throw Error('frame ' + i + ' gutter ' + margin + ' area ' + area);
    if (feet && id !== 'wagon' && Math.abs(foot - feet) > 4)
      throw Error('frame ' + i + ' baseline ' + foot + ' expected ' + feet);
    // Zhao's blue arc spans the top of his skill pose, above the ponytail.
    const arc = id === 'zhao' && i === 14 && top < 74 && run <= 72;
    if (dir === 'spatial' && ((run >= 50 && !arc) || silhouette < 60))
      throw Error('frame ' + i + ' inspect top edge ' + run + 'px, contour area ' + silhouette);
    frames.push({ top, margin, hash });
  }
  return frames;
}
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
let total = 0;
const summary = {};
try {
  const page = await browser.newPage();
  for (const frame of sheets) {
    const path = join(assets, frame.dir, frame.id + '.webp');
    const source = 'data:image/webp;base64,' + readFileSync(path).toString('base64');
    try {
      const frames = await page.evaluate(inspect, { source, frame });
      assert.equal(new Set(frames.map((f) => f.hash)).size, frames.length, 'duplicate silhouette');
      if (frame.dir === 'spatial')
        for (const [index, limit] of Object.entries(limits[frame.id] || {})) {
          assert.ok(
            frames[index].top <= limit,
            'possible crop at frame ' + index + ' (top ' + frames[index].top + ', expected <= ' + limit + ')',
          );
        }
      const stats = (summary[frame.dir] ??= { sheets: 0, frames: 0, minMargin: Infinity });
      stats.sheets++;
      stats.frames += frames.length;
      stats.minMargin = Math.min(stats.minMargin, ...frames.map((f) => f.margin));
      total += frames.length;
    } catch (e) {
      throw Error(path + ' ' + e.message);
    }
  }
} finally {
  await browser.close();
}
console.table(summary);
assert.equal(sheets.length, 72);
assert.equal(total, 888);
console.log('PASS: ' + sheets.length + ' atlases, ' + total + ' registered frames.');
