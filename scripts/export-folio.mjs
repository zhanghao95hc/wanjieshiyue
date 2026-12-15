// Lossy WebP for painted surfaces with lossless transparency for the logo.
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const output = 'public/assets/folio';
const quality = { 'technique-ink': .96, 'duel-ground': .94, chart: .90, 'field-pieces': .96, paper: .83, cover: .945, cloister: .93, logotype: .97, lan: .94, liang: .94, zhao: .94 };
const selected = process.argv.slice(2);
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  for (const [name, q] of Object.entries(quality)) {
    if (selected.length && !selected.includes(name)) continue;
    const src = 'data:image/png;base64,' + readFileSync(`art/folio/${name}.png`).toString('base64');
    const result = await page.evaluate(async ({ src, q }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      canvas.getContext('2d').drawImage(img, 0, 0);
      return canvas.toDataURL('image/webp', q);
    }, { src, q });
    if (!result.startsWith('data:image/webp;base64,')) throw Error('Missing WebP encoder');
    const bytes = Buffer.from(result.split(',')[1], 'base64');
    writeFileSync(`${output}/${name}.webp`, bytes);
    console.log(name, bytes.length);
  }
} finally {
  await browser.close();
}
