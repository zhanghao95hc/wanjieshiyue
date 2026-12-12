// Source images are kept outside the public build. This step is only needed
// when replacing artwork. No native image conversion library is needed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  for (const id of ['salt', 'vale', 'frost']) {
    const input = readFileSync('art/horizons-v10/' + id + '.png');
    const webp = await page.evaluate(async (base64) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + base64;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      canvas.getContext('2d').drawImage(image, 0, 0);
      return canvas.toDataURL('image/webp', 0.9).split(',')[1];
    }, input.toString('base64'));
    const output = Buffer.from(webp, 'base64');
    writeFileSync('public/assets/spatial/horizon-' + id + '.webp', output);
    console.log(id, output.length);
  }
} finally {
  await browser.close();
}
