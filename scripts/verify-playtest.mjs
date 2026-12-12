// Run against the extracted Windows package with an isolated loopback server.
// PLAYWRIGHT_PATH can point to a local Playwright install. No player profile is used.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
if (!process.argv[2]) throw Error('请指定解压后的试玩包目录');
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http');
const pack = path.resolve(process.argv[2]),
  www = path.join(pack, 'www');
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
  const file = path.resolve(www, '.' + (p === '/' ? '/index.html' : p));
  if (!file.startsWith(www + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader(
    'Content-Type',
    {
      '.html': 'text/html; charset=utf-8',
      '.js': 'text/javascript; charset=utf-8',
      '.css': 'text/css; charset=utf-8',
      '.woff2': 'font/woff2',
      '.svg': 'image/svg+xml',
      '.webp': 'image/webp',
      '.png': 'image/png',
      '.json': 'application/json',
    }[path.extname(file)] || 'application/octet-stream',
  );
  fs.createReadStream(file).pipe(res);
});
server.listen(0, '127.0.0.1');
server.unref();
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright'),
  assert = require('node:assert/strict');
const folder = process.argv[3] || 'docs/qa/0.10.0';
fs.mkdirSync(folder, { recursive: true });
const screens = path.join(folder, '10-release-');
(async () => {
  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || 'msedge',
    args: ['--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } }),
    errors = [];
  const el = (s) => page.locator(s),
    button = (t) => page.getByRole('button', { name: t, exact: true });
  const wait = (ms) => page.waitForTimeout(ms),
    mobile = () => page.setViewportSize({ width: 390, height: 844 }),
    desktop = () => page.setViewportSize({ width: 1440, height: 900 });
  const snap = async (name, fullPage = false) => {
    await page.evaluate(() => document.fonts.ready);
    await wait(400);
    await page.screenshot({ path: screens + name + '.jpg', quality: 90, fullPage });
    console.log(
      name,
      await page.evaluate(() => [
        innerWidth,
        innerHeight,
        document.documentElement.scrollWidth,
        document.documentElement.scrollHeight,
        ...[...document.querySelectorAll('.exp-dossier footer')].map((e) => e.getBoundingClientRect().bottom),
      ]),
    );
  };
  page.setDefaultTimeout(24000);
  page.on('pageerror', (e) => errors.push('pageerror ' + e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 100));
  });
  try {
    const base = 'http://127.0.0.1:' + server.address().port + '/';
    await page.goto(base);
    await page.evaluate(() =>
      localStorage.setItem(
        'worlds-oath.preferences.v1',
        JSON.stringify({ flat: true, fast: true, reduced: true, audio: false }),
      ),
    );
    await page.reload();
    const importSave = async (filename) => {
      await button('读取存档与备份').click();
      await el('input[type=file]').setInputFiles(filename);
      await el('.company-panel,.battle-layout,.camp-screen,.council-screen').first().waitFor();
    };
    await importSave(path.join(pack, '潮痕工坊_章节起点.json'));
    await button('研修').click();
    await el('.exp-student select').selectOption('zhao');
    await el('[data-career="scholar"]').click();
    await el('[data-career="tactician"]').click();
    assert.match(await el('.exp-dossier').innerText(), /军师\s*移动 5\s+攻速 10\s+战技 1–2 格 × 3/);
    await snap('career');
    await mobile();
    await snap('career-mobile', true);
    await desktop();
    await button('编队').click();
    await el('.support-link').click();
    await snap('stories');
    await el('.vow-list button').filter({ hasText: '绳尾的红布' }).click();
    for (let i = 0; i < 4; i++) await el('.support-next').click();
    await snap('choice');
    await mobile();
    await snap('choice-mobile');
    await desktop();
    await el('.vow-decide>div button').nth(1).click();
    assert.match(await el('.vow-details').innerText(), /赵云将轮休/);
    await el('.support-deploy').click();
    await snap('support-party');
    await el('.exp-dossier footer .button').click();
    await el('.story-skip').click();
    await el('.party-member:enabled').first().waitFor({ timeout: 40000 });
    await wait(700);
    await snap('field');
    console.log('vow', await el('.vow-status').innerText(), await el('.vow-status').getAttribute('title'));
    await page.keyboard.press('i');
    await el('.recon nav').waitFor();
    await snap('all');
    await el('.recon nav button').nth(2).click();
    await snap('intel');
    assert.equal(await el('.recon-row').count(), 2);
    await mobile();
    await snap('intel-mobile');
    await el('[data-enemy="keeper-north"] .recon-locate').click();
    await el('[data-unit="keeper-north"].selected').waitFor();
    await wait(400);
    await snap('locate-mobile');
    const box = await el('[data-unit="keeper-north"].selected').boundingBox();
    assert.ok(box && box.x > 0 && box.x + box.width < 390);
    await page.setViewportSize({ width: 1280, height: 720 });
    await el('.recon-open').click();
    await el('[data-enemy="keeper-south"] .recon-locate').click();
    await el('[data-unit="keeper-south"].selected').waitFor();
    await wait(450);
    await snap('located');
    await desktop();
    await page.setViewportSize({ width: 1280, height: 720 });
    await el('.recon-open').click();
    await el('.recon nav button').nth(1).click();
    await el('[data-enemy="post0"] .recon-locate').click();
    await el('.order-risk').waitFor();
    await snap('marks');
    const health = await el('.party-member em').first().boundingBox(),
      log = await el('.live-log').boundingBox();
    assert.ok(health && health.y + health.height < log.y, '720p HP text clear of battle log');
    for (let [s, val] of [
      ['.order-stop', '3,4'],
      ['.order-risk', '3,5'],
    ])
      assert.equal(await el(s).getAttribute('data-position'), val);
    console.log('intent', await el('.order-hint').innerText());
    await mobile();
    await snap('marks-mobile');
    await desktop();
    await el('.party-member').nth(3).click();
    await el('.skill-command').click();
    await el('[data-unit="lan"] .token-select').press('Enter');
    await el('.combat-forecast .button.primary').first().click();
    await wait(1500);
    await snap('action');
    await page.reload();
    await button('继续旅程').click();
    await el('.vow-status').waitFor();
    await wait(500);
    console.log('reloaded', await el('.vow-status').innerText(), await el('.party-strip').innerText());
    assert.ok((await el('.vow-status').innerText()).includes('约定生效'));
    assert.ok((await el('.party-member').nth(3).innerText()).includes('已行动'));
    const info = await page.evaluate(() => {
      const s = JSON.parse(localStorage.getItem('worlds-oath.prologue.v1.auto')).state;
      return [s.roster.zhao.career, Object.values(s.supportChoices), s.battle.partners.vow];
    });
    assert.deepEqual(info, ['tactician', [1], 1]);
    console.log('persist ok');
    await page.evaluate(() =>
      localStorage.setItem(
        'worlds-oath.preferences.v1',
        JSON.stringify({ flat: false, fast: true, reduced: true, audio: false }),
      ),
    );
    await page.reload();
    await button('继续旅程').click();
    await el('[data-renderer="webgl"]').waitFor();
    await el('.party-member:enabled').first().waitFor({ timeout: 45000 });
    await el('.recon-open').click();
    await el('[data-enemy="post0"] .recon-locate').click();
    await el('.order-pins.in-world .order-risk').waitFor();
    await wait(700);
    await snap('webgl');
    await mobile();
    await el('.recon-open').click();
    await el('[data-enemy="keeper-south"] .recon-locate').click();
    await wait(1300);
    await snap('webgl-mobile');
    const focus = await el('.selected[data-unit="keeper-south"]').boundingBox();
    assert.ok(focus && Math.abs(focus.x + focus.width / 2 - 195) < 32);
    console.log('errors', errors);
    assert.equal(errors.length, 0);
  } catch (e) {
    console.log(e.message, errors, (await el('body').innerText()).slice(-380));
    await snap('debug');
    process.exitCode = 1;
  } finally {
    server.close();
    await browser.close();
  }
})();
