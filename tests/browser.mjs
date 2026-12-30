import { test } from 'node:test';
import assert from 'node:assert/strict';
import { preview } from 'vite';
import { chromium } from 'playwright-core';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';

const key = 'lantern-atlas.bellwater.v1';
const button = (page, name) => page.getByRole('button', { name, exact: true });
async function snapshot(page) {
  await page.getByText('Saved locally').waitFor();
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)), key);
}
async function png(page) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    button(page, 'Export PNG').click()
  ]);
  assert.equal(download.suggestedFilename(), 'Bellwater.png');
  return readFile(await download.path());
}
const pixels = (file) => sharp(file).ensureAlpha().raw().toBuffer();
function assertSame(before, after) {
  assert.ok(before.equals(after), 'Private edits must leave every handout pixel unchanged');
}

test(
  'browser editor, privacy boundary, persistence and responsive layout',
  { timeout: 180000 },
  async (t) => {
    const server = await preview({ preview: { host: '127.0.0.1', port: 0, strictPort: false } });
    t.after(() => server.close());
    const browser = await chromium.launch({ channel: process.env.ATLAS_BROWSER || 'msedge' });
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const url = server.resolvedUrls.local[0];
    const requests = [];
    page.on('request', (request) => {
      if (!request.url().startsWith(url)) requests.push(request.url());
    });
    await page.goto(url);
    await page.locator('.marker').first().waitFor();
    assert.equal((await snapshot(page)).pins.length, 2);
    await documentReady();

    await t.test('each starter pin can be clicked clear of the toolbar', async () => {
      for (const [width, height] of [
        [1440, 900],
        [1280, 720],
        [1024, 768],
        [860, 600],
        [390, 844],
        [360, 780],
        [1920, 900]
      ]) {
        await page.setViewportSize({ width, height });
        await documentReady();
        const sizes = await page.evaluate(() => ({
          width: document.body.scrollWidth,
          markers: [...document.querySelectorAll('.marker')].map((marker) => {
            const b = marker.getBoundingClientRect();
            return [0.3, 0.6].every((k) =>
              marker.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height * k))
            );
          })
        }));
        assert.equal(sizes.width, width);
        assert.deepEqual(sizes.markers, [true, true], 'unobstructed at ' + width + '×' + height);
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await documentReady();
    });

    await t.test('preview, legend and PNG contain only the revealed public pin', async () => {
      const blank = await png(page);
      await button(page, 'Reveal to players').click();
      const first = await png(page);
      assert.equal((await sharp(first).metadata()).width, 1800);
      assert.ok(!blank.equals(first));
      const phrase = 'PRIVATE-KELP-17';
      await page.getByLabel('Private note').fill(phrase);
      const cove = page.locator('[data-pin=hidden-cove]');
      const bounds = await cove.boundingBox();
      await page.mouse.move(bounds.x + 18, bounds.y + 16);
      await page.mouse.down();
      await page.mouse.move(bounds.x + 111, bounds.y - 109, { steps: 7 });
      await page.mouse.up();
      const saved = await snapshot(page);
      assert.ok(saved.pins[1].x > 0.2);
      assert.equal(saved.pins[0].note, phrase);
      await page.getByLabel('Public caption').fill('Not yet public');
      await button(page, 'Zoom in').click();
      await button(page, 'Map layers').click();
      await button(page, 'Grid').click();
      await page.keyboard.press('Escape');
      const edited = await png(page);
      assertSame(await pixels(first), await pixels(edited));
      assert.ok(!edited.includes(Buffer.from(phrase)));
      await button(page, 'Compare views').click();
      const canvas = page.locator('canvas');
      await canvas.waitFor();
      const alt = await canvas.getAttribute('aria-label');
      assert.match(alt, /1. Old Light The lamp burns green at low tide\./);
      assert.doesNotMatch(alt, /Cove|KELP|Not yet/);
      await button(page, 'Player preview').click();
      assert.equal(await page.locator('textarea,.marker').count(), 0);
      const preview = await page.locator('canvas').evaluate((canvas) => canvas.toDataURL());
      assertSame(await pixels(first), await pixels(Buffer.from(preview.split(',')[1], 'base64')));
      await page.reload();
      assert.deepEqual(
        (await snapshot(page)).pins,
        saved.pins.map((pin, i) => (i ? { ...pin, caption: 'Not yet public' } : pin))
      );
      assertSame(await pixels(first), await pixels(await png(page)));
      await page.getByLabel('Public caption').fill('A new public clue.');
      assert.ok(!(await pixels(first)).equals(await pixels(await png(page))));
      await button(page, 'Hide from players').click();
      assertSame(await pixels(blank), await pixels(await png(page)));
    });

    await t.test('add, rename, edit, search, move, delete, undo, redo and reset', async () => {
      await button(page, 'Add pin').click();
      await page.locator('.viewport').click({ position: { x: 420, y: 246 } });
      await page.getByLabel('Pin name').fill('Quayside');
      await page.keyboard.press('Enter');
      const created = (await snapshot(page)).pins.at(-1);
      assert.equal(created.name, 'Quayside');
      assert.equal(created.revealed, false);
      await button(page, 'Pin options').click();
      await button(page, 'Anchor').click();
      assert.equal((await snapshot(page)).pins.at(-1).icon, 'Anchor');
      await button(page, 'Search locations').click();
      await page.getByLabel('Find a location').fill('qua');
      assert.equal(await page.locator('.entry').count(), 1);
      await button(page, 'Close search').click();
      await page.locator('.marker').last().focus();
      await page.keyboard.press('ArrowRight');
      assert.ok((await snapshot(page)).pins.at(-1).x > created.x);
      await button(page, 'Pin options').click();
      await button(page, 'Delete pin').click();
      await page.getByRole('dialog').getByText('Delete pin', { exact: true }).click();
      assert.equal((await snapshot(page)).pins.length, 2);
      await button(page, 'Undo').click();
      assert.equal((await snapshot(page)).pins.length, 3);
      await button(page, 'Redo').click();
      assert.equal((await snapshot(page)).pins.length, 2);
      await button(page, 'Bellwater').click();
      await button(page, 'Restore sample map').click();
      await button(page, 'Restore sample').click();
      await page.keyboard.press('p');
      await page.keyboard.press('Enter');
      const added = (await snapshot(page)).pins.at(-1);
      assert.equal(added.name, '');
      assert.equal(added.revealed, false);
      assert.equal((await snapshot(page)).pins.length, 3);
    });
    assert.deepEqual(requests, []);
    assert.deepEqual(errors, []);
    async function documentReady() {
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))
        );
      });
    }
  }
);
