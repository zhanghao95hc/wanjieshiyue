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
const version = require('../package.json').version.replaceAll('.', '');
const folder = process.argv[3] || path.join(require('node:os').tmpdir(), 'worlds-oath-' + version);
fs.mkdirSync(folder, { recursive: true });
const screens = path.join(folder, version.replace(/^0/, '') + '-release-');
const desktopOnly = process.argv.includes('--desktop-only');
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
    await el('.frontispiece').waitFor();
    await el('.frontispiece h1 img').evaluate((img) => img.decode());
    assert.equal(await el('.cover-commands .selected').innerText(), '开始新旅程');
    await snap('title');
    if (!desktopOnly) {
      await mobile();
      await snap('title-mobile');
      await desktop();
    }
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await el('.save-panel').waitFor();
    await page.keyboard.press('Escape');
    await button('开始新旅程').click();
    await page.getByLabel('你的名字').fill('岚月');
    await button('故事').click();
    await button('启程').click();
    await el('.dialogue-box').waitFor();
    await snap('prologue');
    await button('继续').click();
    assert.equal(await el('.dialogue-speaker h2').innerText(), '岚月');
    await button('上一句').click();
    assert.equal(await el('.dialogue-speaker h2').innerText(), '诸葛亮');
    await button('返回标题菜单').click();
    await page.reload();
    await button('开始新旅程').click();
    await el('.replace-warning').waitFor();
    await button('返回').click();
    await button('继续旅程').click();
    assert.equal(await el('.dialogue-speaker h2').innerText(), '岚月');
    await button('返回标题菜单').click();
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
    assert.match(
      await el('.exp-dossier').innerText(),
      /军师\s*移动 5\s+攻速 10\s+个人技 1–2 格 × 3\s+职业技 · 封阵\s+2–4格/,
    );
    await snap('career');
    if (!desktopOnly) {
      await mobile();
      await snap('career-mobile', true);
      await desktop();
    }
    await button('编队').click();
    await el('.support-link').click();
    await snap('stories');
    await el('.vow-list button').filter({ hasText: '绳尾的红布' }).click();
    for (let i = 0; i < 4; i++) await el('.support-next').click();
    await snap('choice');
    if (!desktopOnly) {
      await mobile();
      await snap('choice-mobile');
      await desktop();
    }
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
    assert.equal(await el('.recon-row .elite-state').count(), 2);
    if (!desktopOnly) await mobile();
    if (!desktopOnly) await snap('intel-mobile');
    await el('[data-enemy="keeper-north"] .recon-locate').click();
    await el('[data-unit="keeper-north"].selected').waitFor();
    await wait(400);
    if (!desktopOnly) await snap('locate-mobile');
    const box = await el('[data-unit="keeper-north"].selected').boundingBox();
    assert.ok(box && box.x > 0 && box.x + box.width < page.viewportSize().width);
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
    if (!desktopOnly) {
      await mobile();
      await snap('marks-mobile');
      await desktop();
    }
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
    if (!desktopOnly) await mobile();
    await el('.recon-open').click();
    await el('[data-enemy="keeper-south"] .recon-locate').click();
    await wait(1300);
    if (!desktopOnly) await snap('webgl-mobile');
    const focus = await el('.selected[data-unit="keeper-south"]').boundingBox();
    assert.ok(focus && Math.abs(focus.x + focus.width / 2 - page.viewportSize().width / 2) < 32);
    async function resetView() {
      await desktop();
      await page.evaluate(() =>
        localStorage.setItem(
          'worlds-oath.preferences.v1',
          JSON.stringify({ flat: true, fast: true, reduced: true, audio: false }),
        ),
      );
      await page.reload();
    }
    // Start from the public saves. Exercise real commands, including the charge after reload.
    await resetView();
    await importSave(path.join(pack, '潮痕工坊_章节起点.json'));
    await button('研修').click();
    await el('.exp-student select').selectOption('zhao');
    await el('[data-career="warden"]').click();
    await el('[data-career="marshal"]').click();
    await snap('marshal');
    if (!desktopOnly) {
      await mobile();
      await snap('marshal-mobile', true);
      await desktop();
    }
    await el('.exp-dossier footer .button').click();
    await el('.story-skip').click();
    await el('.party-member:enabled').first().waitFor({ timeout: 40000 });
    console.log(await el('.party-strip').innerText());
    await el('[data-unit="zhao"] .token-select').first().press('Enter');
    await el('.art-command').first().click();
    await el('[data-unit="lan"] .token-select').first().press('Enter');
    await el('.combat-forecast .button.primary').first().waitFor();
    await snap('art');
    await el('.combat-forecast .button.primary').first().click();
    await wait(1950);
    await snap('after-art');
    await page.reload();
    await button('继续旅程').click();
    await el('.party-member:enabled').first().waitFor();
    assert.match(await el('.party-member').nth(1).innerText(), /已行动/);
    await page.reload();
    await importSave(path.join(pack, '归航灯塔_章节起点.json'));
    await snap('beacon-camp');
    await button('调度').click();
    await snap('beacon-prep');
    assert.equal(await el('.deployment-guide .painted-piece').count(), 4);
    await button('编队').click();
    const newcomers = el('select[aria-label="伙伴名册"]');
    await newcomers.selectOption({ label: '远征新援' });
    assert.equal(await el('.company-list button').count(), 18);
    const roles = el('select[aria-label="战斗职责"]');
    await roles.selectOption({ label: '游击' });
    assert.deepEqual(
      await el('.company-list button').evaluateAll((list) => list.map((node) => node.dataset.hero).sort()),
      ['ganning', 'suiyu'],
    );
    await roles.selectOption('');
    await el('[data-hero="ganning"]').click();
    assert.match(await el('.company-card').innerText(), /本轮位移至少三格/);
    await el('.company-card .growth-preview summary').click();
    await snap('ganning-growth', true);
    if (!desktopOnly) {
      await mobile();
      await snap('ganning-mobile', true);
      await desktop();
    }
    await newcomers.selectOption({ label: '全部' });
    assert.equal(await el('.company-list button').count(), 51);
    await el('.support-link').click();
    await el('.vow-list button').filter({ hasText: '绳尾的红布' }).click();
    await el('.vow-follow').click();
    for (let i = 0; i < 3; i++) await el('.support-next').click();
    await snap('beacon-reply');
    if (!desktopOnly) {
      await mobile();
      await snap('beacon-reply-mobile');
      await desktop();
    }
    await el('.vow-follow-choice').first().click();
    await el('.vow-details').waitFor();
    await page.reload();
    await button('继续旅程').click();
    await el('.exp-dossier footer .button').click();
    await el('.story-skip').click();
    await el('.party-member:enabled').first().waitFor({ timeout: 40000 });
    await page.keyboard.press('Escape');
    assert.match(await el('.objective-strip').innerText(), /分守两端/);
    await snap('beacon-flat');
    const checkGuide = async () => {
      const list = el('.field-objectives');
      await list.waitFor({ state: 'visible' });
      assert.equal(await list.locator('button').count(), 4);
      assert.equal(await el('.field-pieces .painted-piece').count(), 4);
      const focus = el('.field-ribbon strong'), before = await focus.innerText();
      const row = list.locator('button').filter({ hasText: '救生绞盘' });
      await row.click();
      assert.equal(await el('.field-pin b').innerText(), 'J6');
      assert.equal(await focus.innerText(), before);
      assert.equal(await row.getAttribute('aria-pressed'), 'true');
      await row.click();
      assert.equal(await el('.field-pin').count(), 0);
      await button('资料').click();
      await button('收起资料').click();
      await list.waitFor({ state: 'visible' });
    };
    await checkGuide();
    if (!desktopOnly) {
      await mobile();
      await snap('beacon-mobile');
      await desktop();
    }
    await page.evaluate(() => {
      let k = 'worlds-oath.preferences.v1';
      localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)), flat: false }));
    });
    await page.reload();
    await button('继续旅程').click();
    await el('[data-renderer="webgl"]').waitFor({ timeout: 30000 });
    await el('.party-member:enabled').first().waitFor({ timeout: 45000 });
    await page.keyboard.press('Escape');
    await wait(1100);
    await snap('beacon-spatial');
    await checkGuide();
    await resetView();
    await button('继续旅程').click();
    const ready = () => el('.party-member:enabled').first().waitFor({ timeout: 35000 });
    const pick = async (id) => {
      await ready();
      await el('[data-unit="' + id + '"] .token-select')
        .first()
        .press('Enter');
    };
    const command = (label) => el('.local-command').filter({ hasText: label }).first().click();
    const walk = async (id, cell) => {
      console.log('walk', id, cell);
      await pick(id);
      await el('.unit-commands button').first().click();
      await el('[data-cell="' + cell + '"].movable').press('Enter');
      await el('.undo-command').first().waitFor();
    };
    const fight = async (target, skill = false) => {
      await el(skill ? '.skill-command' : '.attack-command')
        .first()
        .click();
      await el('[data-unit="' + target + '"] .token-select')
        .first()
        .press('Enter');
      await el('.combat-forecast .button.primary').first().click();
    };
    await walk('hermione', '6,8');
    await fight('dockhand');
    await walk('shuodeng', '6,2');
    await fight('lookout');
    await walk('liang', '7,5');
    await fight('lookout', true);
    await walk('alu', '9,2');
    await command('先亮北灯');
    await walk('lan', '6,5');
    await command('待命');
    await walk('eve', '5,5');
    await command('待命');
    await ready();
    await page.keyboard.press('e');
    await el('.phase-label b').filter({ hasText: /^2/ }).waitFor({ timeout: 45000 });
    await ready();
    await walk('alu', '9,5');
    await command('绞盘救援');
    await walk('eve', '8,8');
    await command('点亮南灯');
    await walk('hermione', '8,7');
    await fight('jetty');
    await walk('lan', '10,6');
    await fight('fogmaster');
    await walk('liang', '12,5');
    await snap('beacon-hold');
    await command('待命');
    await walk('shuodeng', '11,2');
    await fight('beacon-north');
    await ready();
    await page.keyboard.press('e');
    await el('.phase-label b').filter({ hasText: /^3/ }).waitFor({ timeout: 45000 });
    await pick('liang');
    await snap('beacon-signal');
    await command('发出归航信号');
    await button('查看战报').click();
    assert.match(await el('.report-paper').innerText(), /小艇获救/);
    await snap('beacon-report');
    assert.equal(await el('.report-deed [data-piece="signal"]').count(), 1);
    if (!desktopOnly) await mobile();
    if (!desktopOnly) await snap('beacon-report-mobile', true);
    const portraitsInFrame = await el('.report-ledger .growth-likeness').evaluateAll((frames) =>
      frames.length === 6 && frames.every((frame) => {
        const face = frame.querySelector('.sprite-art');
        const box = frame.getBoundingClientRect(), art = face.getBoundingClientRect();
        return getComputedStyle(face).backgroundImage !== 'none' &&
          art.left <= box.left + 1 && art.right >= box.right - 1 &&
          art.top <= box.top + 1 && art.bottom >= box.bottom - 1;
      }),
    );
    assert.ok(portraitsInFrame, 'report must display every deployed portrait');
    await desktop();
    await button('翻开归航簿').click();
    await el('.dialogue-next').click();
    await snap('beacon-last');
    await el('.story-skip').click();
    await el('.complete-panel').waitFor();
    await snap('beacon-finish');
    assert.match(await el('.complete-panel').innerText(), /第七行/);
    await page.reload();
    await button('继续旅程').click();
    await el('.complete-panel').waitFor();
    await button('查看支援手记').click();
    await el('.vow-archive details summary').first().click();
    await el('.vow-ending').first().waitFor();
    await el('.vow-ending').first().scrollIntoViewIfNeeded();
    await snap('beacon-archive');
    // Deploy the final wave using only the roster UI. Confirm the saved team is playable.
    await resetView();
    await importSave(path.join(pack, '归航灯塔_章节起点.json'));
    await button('编队').click();
    const relief = ['ganning', 'suiyu', 'yinsuo', 'yunxiao', 'freyr'];
    for (const [i, id] of relief.entries()) {
      await el('.company-slots button')
        .nth(i + 1)
        .click();
      await el('[data-hero="' + id + '"]').click();
      await el('.company-card .button.primary').click();
    }
    await snap('relief-party', true);
    await el('.exp-dossier footer .button').click();
    await el('.story-skip').click();
    await ready();
    await page.reload();
    await button('继续旅程').click();
    await ready();
    for (const id of relief)
      await el('[data-unit="' + id + '"] .token-select')
        .first()
        .waitFor();
    await snap('relief-field');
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
