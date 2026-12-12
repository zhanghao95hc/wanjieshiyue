// One-off art export. Set PLAYWRIGHT_PATH to a local Playwright module, or install it separately.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const sourceDir = 'art/company/portraits-09';
const portraits = 'public/assets/characters/portraits';
const faces = 'public/assets/characters/faces';
mkdirSync(faces, { recursive: true });
const { order } = JSON.parse(readFileSync(join(sourceDir, 'prompts.json'), 'utf8'));
const splitLines = { vilan: 499, shu: 497, feng: 500, norse: 512, academy: 512, harbor: 512 };
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  for (const { sheet, ids } of order) {
    const source =
      'data:image/png;base64,' + readFileSync(join(sourceDir, sheet + '.png')).toString('base64');
    const output = await page.evaluate(
      async ({ source, split }) => {
        const art = new Image();
        art.src = source;
        await art.decode();
        if (art.width !== 1536 || art.height !== 1024) throw Error('Unexpected sheet size');
        return Array.from({ length: 4 }, (_, i) => {
          const x = (i % 2) * 768,
            y = i < 2 ? 0 : split,
            h = i < 2 ? split : 1024 - split;
          const canvas = document.createElement('canvas');
          canvas.width = 768;
          canvas.height = h;
          const g = canvas.getContext('2d');
          g.drawImage(art, -x, -y);
          const portrait = canvas.toDataURL('image/webp', 0.93).split(',')[1];
          const face = document.createElement('canvas');
          face.width = face.height = 128;
          const ctx = face.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          const extent = h * 0.87;
          ctx.drawImage(canvas, (768 - extent) / 2, 0, extent, extent, 0, 0, 128, 128);
          return [portrait, face.toDataURL('image/webp', 0.94).split(',')[1]];
        });
      },
      { source, split: splitLines[sheet] },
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
