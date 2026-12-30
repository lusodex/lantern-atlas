import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';

test(
  'portable page plays, exports the real file and launches a working offline editor',
  { timeout: 120000 },
  async (t) => {
    const browser = await chromium.launch({ channel: process.env.ATLAS_BROWSER || 'msedge' });
    t.after(() => browser.close());
    const page = await browser.newPage({ offline: true, viewport: { width: 1420, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    page.on('request', (request) => {
      if (/^https?:/.test(request.url())) errors.push(request.url());
    });
    await page.goto(pathToFileURL(resolve('release/Lantern-Atlas.html')).href);
    const video = page.locator('video');
    const duration = await video.evaluate(async (el) => {
      el.muted = true;
      await el.play();
      el.pause();
      return el.duration;
    });
    assert.ok(duration >= 30 && duration <= 45);
    await page.evaluate(
      async () => await Promise.all([...document.images].map((img) => img.decode()))
    );
    const [dl] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('link', { name: /Download/ }).click()
    ]);
    assert.equal(dl.suggestedFilename(), 'Bellwater.png');
    assert.ok((await readFile(await dl.path())).equals(await readFile('portfolio/Bellwater.png')));
    await page.getByText('Try the editor').click();
    const app = page.frameLocator('iframe');
    await app.getByRole('button', { name: 'Reveal to players', exact: true }).click();
    await app.getByRole('button', { name: 'Player preview', exact: true }).click();
    await app.locator('canvas[aria-label*="lamp burns green"]').waitFor();
    const [generated] = await Promise.all([
      page.waitForEvent('download'),
      app.getByRole('button', { name: 'Export PNG' }).click()
    ]);
    assert.ok((await readFile(await generated.path())).length > 100000);
    await page.getByText('Back to portfolio').click();
    for (const [width, height] of [
      [1080, 820],
      [768, 900],
      [375, 850],
      [320, 640]
    ]) {
      await page.setViewportSize({ width, height });
      assert.ok(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        'fits ' + width
      );
    }
    assert.deepEqual(errors, []);
  }
);
