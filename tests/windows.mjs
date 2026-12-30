import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve } from 'node:path';
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, existsSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { createServer } from 'node:net';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const run = promisify(execFile);
const exe = resolve(process.env.ATLAS_EXE || 'src-tauri/target/release/lantern-atlas.exe');
assert.ok(existsSync(exe), 'First build the Windows release');
const work = resolve('.cache', 'win-' + Date.now());
mkdirSync(work, { recursive: true });
console.log('Testing', exe, 'in', work);
const frames = resolve('.cache', 'capture');
mkdirSync(frames, { recursive: true });
const scenarios = [];
const button = (name) => page.getByRole('button', { name, exact: true });
const visible = async (text) => page.getByText(text, { exact: true }).first().waitFor();
let app, browser, page;
const errors = [],
  requests = new Set();

async function start() {
  // Ephemeral, local-only test connection for our newly created WebView2 instance.
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const url = 'http://127.0.0.1:' + socket.address().port;
  const flags =
    '--remote-debugging-address=127.0.0.1 --remote-debugging-port=' +
    socket.address().port +
    ' --disable-background-networking --host-resolver-rules="MAP * ~NOTFOUND"';
  socket.close();
  await once(socket, 'close');
  app = spawn(exe, ['--demo'], {
    windowsHide: true,
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: resolve(work, 'webview'),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: flags
    }
  });
  app.on('error', (error) => console.error(error));
  for (let i = 0; i < 150; i++) {
    if (app.exitCode !== null) throw new Error('Process exited ' + app.exitCode);
    const ready = await fetch(url + '/json/list')
      .then((r) => r.json())
      .catch(() => []);
    if (ready.length && i % 10 === 0)
      console.log(
        'Webview endpoints',
        ready.map((p) => p.url)
      );
    if (ready.some((p) => p.url.includes('tauri.localhost'))) break;
    await wait(250);
  }
  browser = await chromium.connectOverCDP(url);
  const context = browser.contexts()[0];
  console.log(
    'App windows',
    context.pages().map((t) => t.url())
  );
  page = context.pages()[0] || (await context.waitForEvent('page', { timeout: 10000 }));
  await page.waitForURL(/tauri\.localhost/, { timeout: 8000 });
  page.setDefaultTimeout(15000);
  page.on('console', (message) => {
    if (message.type() === 'error') console.error(message.text().slice(0, 240));
  });
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (!/^(http:\/\/(?:tauri|ipc)\.localhost\/|asset:|blob:|data:)/.test(request.url()))
      requests.add(request.url());
  });
  await context.setOffline(true);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  console.log(
    'WebView2',
    browser.version(),
    'online:',
    await page.evaluate(() => navigator.onLine),
    await page
      .locator('body')
      .innerText()
      .then((s) => s.slice(0, 180))
  );
  assert.equal(await page.evaluate(() => navigator.onLine), false);
  await visible('Saved locally');
  assert.ok(
    await page
      .locator('.saved')
      .getAttribute('title')
      .then((s) => s.includes('SQLite'))
  );
}
async function close() {
  if (!app || app.exitCode !== null) return;
  const exited = once(app, 'exit');
  // Send a normal close request to this application's own top-level window.
  await run(
    'powershell.exe',
    ['-NoProfile', '-Command', '(Get-Process -Id ' + app.pid + ').CloseMainWindow()'],
    { windowsHide: true }
  );
  if (!(await Promise.race([exited.then(() => true), wait(6000).then(() => false)]))) {
    app.kill();
    throw new Error('Window did not close normally');
  }
  await browser.close().catch(() => {});
  console.log('Closed normally');
}

async function reset() {
  await button('Bellwater').click();
  await button('Restore sample map').click();
  await button('Restore sample').click();
  await visible('Saved locally');
}
async function photo(id, caption, duration, target, source = page) {
  await source.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((image) => image.decode()));
  });
  await wait(240);
  const path = resolve(frames, id + '.png');
  const box = target ? await target.boundingBox() : null;
  const point = box
    ? [Math.round(box.x + box.width * 0.55), Math.round(box.y + box.height * 0.58)]
    : null;
  await source.screenshot({ path });
  scenarios.push({ id, caption, duration, point });
  console.log(id);
}
async function save(name) {
  const path = resolve(work, name + '.png');
  await button('Export PNG').click();
  void page
    .locator('.toast,.failure')
    .first()
    .textContent({ timeout: 13000 })
    .then((t) => console.log('Save status', t))
    .catch(() => {});
  try {
    const result = await run(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', readFileSync('tests/save-dialog.ps1', 'utf8')],
      {
        windowsHide: true,
        env: { ...process.env, ATLAS_TEST_PID: String(app.pid), ATLAS_TEST_PATH: path }
      }
    );
    console.log(result.stdout);
  } catch (err) {
    console.error(err.stdout, err.stderr);
    throw new Error('Native save dialog failed');
  }
  for (let i = 0; i < 80 && !existsSync(path); i++) await wait(150);
  assert.ok(existsSync(path), 'PNG missing');
  console.log('Wrote', path);
  return path;
}

try {
  await start();
  await reset();
  await photo('editor', 'Both locations start hidden on the Bellwater map.', 4, button('Rename pin'));
  await page
    .getByLabel('Private note')
    .fill(
      'The smugglers follow the reef to Hidden Cove. Their skiff leaves at midnight. Look for a red sail.'
    );
  await visible('Saved locally');
  await photo(
    'secret',
    'The smuggling route belongs in the private note.',
    4,
    page.getByLabel('Private note')
  );
  await button('Compare views').click();
  await page.locator('canvas').waitFor();
  await photo(
    'before',
    'The player handout starts with the unmarked harbor.',
    4,
    button('Reveal to players')
  );
  await button('Reveal to players').click();
  await page.locator('canvas[aria-label*="lamp burns green"]').waitFor();
  await visible('Saved locally');
  await photo(
    'after',
    'Reveal Old Light. Only its public clue appears in the legend.',
    5,
    button('Hide from players')
  );
  await button('Editor').click();
  await photo('revealed', 'Hidden Cove stays on the game master’s map.', 4, button('Export PNG'));
  const first = await save('First');
  await page.getByLabel('Private note').fill('PRIVATE-BELLWATER-017');
  await wait(3000);
  const cove = page.locator('[data-pin=hidden-cove]');
  const box = await cove.boundingBox();
  await page.mouse.move(box.x + 20, box.y + 18);
  await page.mouse.down();
  for (let step = 0; step < 12; step++) {
    await page.mouse.move(box.x + 20 + 6 * step, box.y + 18 - 9 * step);
    await page.screenshot({ path: resolve(frames, 'drag-' + step + '.png') });
  }
  await page.mouse.up();
  await photo('moved', 'Move Hidden Cove. Its position stays private.', 5, cove);
  await visible('Saved locally');
  const position = await cove.getAttribute('style');
  assert.ok(parseFloat(position.match(/left:\s*([\d.]+)/)[1]) > 19);
  await close();
  await start();
  await page.setViewportSize({ width: 1280, height: 760 });
  await visible('Saved locally');
  assert.equal(await page.getByLabel('Private note').inputValue(), 'PRIVATE-BELLWATER-017');
  assert.equal(await page.locator('[data-pin=hidden-cove]').getAttribute('style'), position);
  assert.equal(await button('Hide from players').count(), 1);
  const second = await save('Restarted');
  const firstBytes = readFileSync(first),
    lastBytes = readFileSync(second);
  assert.ok(!lastBytes.includes(Buffer.from('PRIVATE-BELLWATER-017')));
  assert.ok(firstBytes.equals(lastBytes), 'Native PNG changed after a private edit and restart');
  console.log(
    'Restarted offline at a different size. Identical native PNGs,',
    firstBytes.length,
    'bytes.'
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await button('Player preview').click();
  await page.locator('canvas').waitFor();
  await wait(3200);
  const preview = await page.locator('canvas').evaluate((c) => c.toDataURL());
  const previewBytes = Buffer.from(preview.split(',')[1], 'base64');
  const pixels = async (file) => sharp(file).ensureAlpha().raw().toBuffer();
  assert.ok(
    (await pixels(firstBytes)).equals(await pixels(previewBytes)),
    'preview and export differ'
  );
  await photo(
    'player',
    'Reopen offline. The revealed pin and clue are still there.',
    4,
    button('Export PNG')
  );
  await reset();
  await close();
  assert.deepEqual(errors, []);
  assert.deepEqual([...requests], []);
  const viewer = await chromium.launch({ channel: 'msedge' });
  try {
    const tab = await viewer.newPage({ viewport: { width: 1440, height: 900 }, offline: true });
    await tab.goto(pathToFileURL(second).href);
    await photo('viewer', 'Open the exported PNG in a separate image viewer.', 5, null, tab);
  } finally {
    await viewer.close();
  }
  copyFileSync(first, 'portfolio/Bellwater.png');
  writeFileSync(resolve(frames, 'shots.json'), JSON.stringify(scenarios, null, 2));
  console.log('Offline launch, edit, export, restart and independent view passed.');
} catch (error) {
  if (page && !page.isClosed()) {
    console.log(
      await page
        .locator('body')
        .innerText({ timeout: 2000 })
        .catch(() => ''),
      errors,
      [...requests]
    );
    await page.screenshot({ path: resolve(work, 'failure.png'), timeout: 2000 }).catch(() => {});
  }
  if (app && app.exitCode === null) app.kill();
  if (browser) await browser.close().catch(() => {});
  throw error;
}
