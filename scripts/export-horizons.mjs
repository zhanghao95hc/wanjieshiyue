// Source images are kept outside the public build. This step is only needed
// when replacing artwork. No native image conversion library is needed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'msedge' });
try {
  const page = await browser.newPage();
  const beacon = process.argv.includes('--beacon');
  const files = beacon
    ? ['beacon', 'beacon-camp', 'beacon-district', 'beacon-dawn', 'horizon-beacon']
    : ['salt', 'vale', 'frost'];
  for (const id of files) {
    const input = readFileSync((beacon ? 'art/beacon/' : 'art/horizons-v10/') + id + '.png');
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
    const name = !beacon
      ? 'spatial/horizon-' + id
      : (id.startsWith('horizon-') ? 'spatial/' : 'expedition/') + id;
    writeFileSync('public/assets/' + name + '.webp', output);
    console.log(id, output.length);
  }
} finally {
  await browser.close();
}
