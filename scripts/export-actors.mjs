// Exports production texture atlases from eight illustrated cels. Art tool only.
// Optional local Playwright install, or set PLAYWRIGHT_PATH to the module.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const version = process.argv.includes('--v12')
  ? 'actors-v12'
  : process.argv.includes('--v11')
    ? 'actors-v11'
    : 'actors-v10';
const src = join('art', version),
  dest = join('public/assets', version);
const spec = JSON.parse(readFileSync(join(src, 'registration.json'), 'utf8'));
mkdirSync(dest, { recursive: true });
const requested = process.argv.slice(2).filter((id) => id !== '--v11' && id !== '--v12');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  for (const [id, registration] of Object.entries(spec)) {
    if (requested.length && !requested.includes(id)) continue;
    const path = join(registration.source || src, id + '.png');
    if (!existsSync(path)) throw Error(path + ' missing');
    const source = 'data:image/png;base64,' + readFileSync(path).toString('base64');
    const output = await page.evaluate(
      async ({ source, cfg }) => {
        const image = new Image();
        image.src = source;
        await image.decode();
        const w = image.naturalWidth,
          h = image.naturalHeight;
        function canvas(width, height) {
          const c = document.createElement('canvas');
          c.width = width;
          c.height = height;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.imageSmoothingQuality = 'high';
          return ctx;
        }
        const g = canvas(w, h);
        g.drawImage(image, 0, 0);
        const pixels = g.getImageData(0, 0, w, h),
          rgba = pixels.data;
        // Flood-fill the opaque cores on the complete sheet so a prop crossing a
        // nominal column never leaks into the neighbouring frame.
        const n = w * h,
          labels = new Int32Array(n),
          queue = new Int32Array(n),
          parts = [];
        for (let start = 0; start < n; start++) {
          if (labels[start] || rgba[4 * start + 3] < 15) continue;
          let left = w,
            top = h,
            right = 0,
            bottom = 0,
            count = 1;
          const key = parts.length + 1;
          queue[0] = start;
          labels[start] = key;
          for (let j = 0; j < count; j++) {
            const a = queue[j],
              x = a % w,
              y = Math.floor(a / w);
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
            for (let yy = Math.max(y - 1, 0); yy <= Math.min(y + 1, h - 1); yy++)
              for (let xx = Math.max(0, x - 1); xx <= Math.min(x + 1, w - 1); xx++) {
                const at = yy * w + xx;
                if (!labels[at] && rgba[at * 4 + 3] >= 15) {
                  labels[at] = key;
                  queue[count++] = at;
                }
              }
          }
          parts.push({
            key,
            left,
            right,
            top,
            bottom,
            count,
            cx: (left + right) / 2,
            cy: (top + bottom) / 2,
          });
        }
        const main = parts
          .filter((v) => v.count > n * 0.009)
          .sort((a, b) => Math.floor((a.cy * 2) / h) - Math.floor((b.cy * 2) / h) || a.cx - b.cx);
        if (main.length !== 8) return { error: 'Expected 8 distinct poses', components: main };
        const owner = new Map(main.map((v, i) => [v.key, i]));
        const rects = main.map((v) => ({ ...v }));
        for (const p of parts) {
          if (p.count < 20 || owner.has(p.key)) continue;
          const centers = main.map((m) =>
            Math.hypot(
              Math.max(m.left - p.cx, 0, p.cx - m.right),
              Math.max(m.top - p.cy, 0, p.cy - m.bottom),
            ),
          );
          const gap = Math.min(...centers),
            i = centers.indexOf(gap);
          if (gap > w * 0.025) continue;
          owner.set(p.key, i);
          const r = rects[i];
          r.left = Math.min(p.left, r.left);
          r.right = Math.max(p.right, r.right);
          r.top = Math.min(p.top, r.top);
          r.bottom = Math.max(p.bottom, r.bottom);
        }
        const frame = 384,
          feet = 346,
          atlas = canvas(4 * frame, 2 * frame);
        let bust, standing;
        const sizes = [];
        const factor = (cfg.height ?? 276) / (rects[0].bottom - rects[0].top + 1);
        for (const [i, r] of rects.entries()) {
          const sw = r.right - r.left + 1,
            sh = r.bottom - r.top + 1;
          const pose = canvas(sw, sh);
          const cut = g.getImageData(r.left, r.top, sw, sh);
          for (let y = 0; y < sh; y++)
            for (let x = 0; x < sw; x++) {
              const at = (y + r.top) * w + x + r.left;
              if (owner.get(labels[at]) !== i) cut.data[4 * (y * sw + x) + 3] = 0;
            }
          pose.putImageData(cut, 0, 0);
          const scale = Math.min(356 / sw, 332 / sh, factor * (cfg.scales?.[i] ?? 1));
          const width = Math.round(sw * scale),
            height = Math.round(sh * scale),
            dx = Math.round((frame - width) / 2) + (cfg.offsets?.[i] ?? 0);
          if (dx < 5 || dx + width >= frame - 5) throw Error('pose horizontal overflow ' + i);
          sizes.push([width, height]);
          atlas.drawImage(
            pose.canvas,
            (i % 4) * frame + dx,
            Math.floor(i / 4) * frame + feet - height,
            width,
            height,
          );
          if (i === 0 && cfg.exportStanding)
            standing = pose.canvas.toDataURL('image/webp', 0.96).split(',')[1];
          if (i === 0 && cfg.bust) {
            const [cx, fraction] = cfg.bust,
              side = sh * fraction;
            const head = canvas(240, 240);
            head.drawImage(pose.canvas, sw * cx - side / 2, -sh * 0.025, side, side, 0, 0, 240, 240);
            bust = head.canvas.toDataURL('image/webp', 0.95).split(',')[1];
          }
        }
        return { bust, standing, sizes, atlas: atlas.canvas.toDataURL('image/webp', 0.94).split(',')[1] };
      },
      { source, cfg: { ...registration, exportStanding: version === 'actors-v12' } },
    );
    if (output.error) {
      console.error(id, output.error, output.components);
      process.exitCode = 1;
      continue;
    }
    writeFileSync(join(dest, id + '.webp'), Buffer.from(output.atlas, 'base64'));
    if (output.standing)
      writeFileSync(
        join('public/assets/characters/heroes', id + '.webp'),
        Buffer.from(output.standing, 'base64'),
      );
    if (output.bust) writeFileSync(join(dest, id + '-bust.webp'), Buffer.from(output.bust, 'base64'));
    console.log(id, output.sizes.map((s) => s.join('x')).join(' '));
  }
} finally {
  await browser.close();
}
