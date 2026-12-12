// One-off art export. Set PLAYWRIGHT_PATH to a local Playwright module, or install it separately.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const harbor = process.argv.includes('--v12');
const sourceDir = harbor ? 'art/actors-v12' : 'art/company/portraits-09';
const portraits = 'public/assets/characters/portraits';
const faces = 'public/assets/characters/faces';
mkdirSync(faces, { recursive: true });
const order = harbor
  ? JSON.parse(readFileSync(join(sourceDir, 'portraits.json'), 'utf8'))
  : JSON.parse(readFileSync(join(sourceDir, 'prompts.json'), 'utf8')).order;
// Coordinates in the original 1536 × 1024 layouts; the columns of a
// hand-painted row need not have their seams on the mathematical thirds.
const crops = {
  portraits3: {
    split: 505,
    edges: [
      [0, 502, 1024, 1536],
      [0, 509, 997, 1536],
    ],
    heads: [
      [0.52, 0.64],
      [0.5, 0.68],
      [0.56, 0.67],
      [0.47, 0.82],
      [0.53, 0.69],
      [0.5, 0.67],
    ],
  },
  portraits4: {
    split: 503,
    edges: [
      [0, 512, 1033, 1536],
      [0, 497, 1035, 1536],
    ],
    heads: [
      [0.53, 0.71],
      [0.5, 0.68],
      [0.56, 0.68],
      [0.5, 0.89],
      [0.56, 0.72],
      [0.5, 0.72],
    ],
  },
  portraits5: {
    split: 505,
    edges: [
      [0, 507, 1012, 1536],
      [0, 488, 1000, 1536],
    ],
    heads: [
      [0.5, 0.69],
      [0.49, 0.67],
      [0.56, 0.69],
      [0.53, 0.79],
      [0.55, 0.68],
      [0.55, 0.62],
    ],
  },
};
const splitLines = { vilan: 499, shu: 497, feng: 500, norse: 512, academy: 512, harbor: 512 };
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  for (const { sheet, ids } of order) {
    const source =
      'data:image/png;base64,' + readFileSync(join(sourceDir, sheet + '.png')).toString('base64');
    const output = await page.evaluate(
      async ({ source, split, layout }) => {
        const art = new Image();
        art.src = source;
        await art.decode();
        if (art.width !== 1536 || art.height !== 1024) throw Error('Unexpected sheet size');
        const cols = layout ? 3 : 2;
        return Array.from({ length: cols * 2 }, (_, i) => {
          const row = Math.floor(i / cols),
            col = i % cols;
          const edges = layout?.edges[row] ?? [0, 768, 1536];
          const x = edges[col],
            y = row === 0 ? 0 : split,
            h = row === 0 ? split : 1024 - split;
          const canvas = document.createElement('canvas');
          canvas.width = edges[col + 1] - x;
          canvas.height = h;
          const g = canvas.getContext('2d');
          g.drawImage(art, -x, -y);
          const portrait = canvas.toDataURL('image/webp', 0.93).split(',')[1];
          const face = document.createElement('canvas');
          face.width = face.height = 128;
          const ctx = face.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          const [center, fraction] = layout?.heads[i] ?? [0.5, 0.87];
          const extent = h * fraction;
          ctx.drawImage(
            canvas,
            Math.round(canvas.width * center - extent / 2),
            0,
            extent,
            extent,
            0,
            0,
            128,
            128,
          );
          return [portrait, face.toDataURL('image/webp', 0.94).split(',')[1]];
        });
      },
      { source, split: crops[sheet]?.split ?? splitLines[sheet], layout: crops[sheet] },
    );
    ids.split(' ').forEach((id, i) => {
      writeFileSync(join(portraits, id + '.webp'), Buffer.from(output[i][0], 'base64'));
      writeFileSync(join(faces, id + '.webp'), Buffer.from(output[i][1], 'base64'));
    });
    console.log(sheet, ids);
  }
} finally {
  await browser.close();
}
