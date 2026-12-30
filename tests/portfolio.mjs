import { chromium } from 'playwright-core';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import ffmpeg from '@ffmpeg-installer/ffmpeg';
const dir = '.cache/capture/';
const shots = JSON.parse(readFileSync(dir + 'shots.json', 'utf8'));
const asset = (file, type = 'image/png') =>
  'data:' + type + ';base64,' + readFileSync(file).toString('base64');
const fonts = ['crimson-pro', 'dm-sans']
  .map(
    (name, index) =>
      '@font-face{font-family:' +
      ['Title', 'DM'][index] +
      ';font-weight:200 900;src:url(' +
      asset(
        'node_modules/@fontsource-variable/' + name + '/files/' + name + '-latin-wght-normal.woff2',
        'font/woff2'
      ) +
      ')}'
  )
  .join('');
const logo = asset('public/lantern.svg', 'image/svg+xml');
for (const id of ['editor', 'after', 'revealed'])
  copyFileSync(dir + id + '.png', 'portfolio/' + (id === 'after' ? 'compare' : id) + '.png');
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage();
  for (const [width, height] of [
    [1280, 769],
    [1000, 750]
  ]) {
    await page.setViewportSize({ width, height });
    await page.setContent(`<!doctype html><style>${fonts}
      body{background:#10191f;margin:0;color:#fff5d9;overflow:hidden}
      main{position:absolute;inset:0;padding:6.3vh 6.2vw;display:flex;flex-direction:column;justify-content:center;
        background:linear-gradient(90deg,#091820ff,#0d1b22ef 16%,#0d1c22b3 38%,#0a171c1a 68%,transparent 79%),linear-gradient(0deg,#091820a1,transparent 24%,transparent 86%,#09182070)}
      #map{position:absolute;width:157vw;left:-15vw;top:-20.75vw}
      #logo{width:7vw;margin-left:-.7vw;margin-bottom:3vh;filter:drop-shadow(0 4px 14px #e09b3044)}
      h1{font:550 11.6vw/.76 Title;color:#fff6e0;letter-spacing:-.04em;margin:0 0 3.5vh -.4vw;text-shadow:0 4px 12px #06151e3b}
      p{font:500 2.33vw/1.35 DM;letter-spacing:-.04em;margin:1vh 0;color:#fff8e7}
      span{margin-top:5vh;display:flex;gap:1vw;align-items:center;font:700 1.22vw DM;color:#f3c678;text-transform:uppercase;letter-spacing:.13em}
      span:before{content:'';width:3.3vw;height:2px;background:#f3c678}
      @media(max-width:1100px){#map{width:178vw;left:-30.2vw;top:-17.9vw}}
      </style>
      <img id="map" src="${asset(dir + 'editor.png')}">
      <main><img id="logo" src="${logo}"><h1>Lantern<br>Atlas</h1>
      <p>Offline maps and handouts<br>for game masters</p><span>Windows desktop app</span></main>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: 'portfolio/cover-' + width + 'x' + height + '.png' });
  }

  await page.setViewportSize({ width: 1440, height: 994 });
  for (const [index, shot] of shots.entries()) {
    await page.setContent(`<!doctype html><style>${fonts}
    body{margin:0;background:#0d181e;color:#fff4da;font:500 25px DM;letter-spacing:-.01em}
    img{display:block}
    footer{height:93px;display:flex;align-items:center;gap:28px;padding:0 36px;border-top:1px solid #304249}
    .number{color:#efbd6d;font-weight:700;letter-spacing:.09em;font-size:18px;border-right:1px solid #40505a;padding:2px 25px 2px 0}
    b{display:flex;align-items:center;margin-left:auto;font:560 29px Title;gap:9px}
    .progress{position:absolute;background:#ebb966;bottom:0;left:0;right:${100 - ((index + 1) * 100) / shots.length}%;height:4px}
    </style><img width="1440" height="900" src="${asset(dir + shot.id + '.png')}"/>
    <footer><span class="number">${String(index + 1).padStart(2, '0')}</span>${shot.caption}<b><img width="36" src="${logo}"/>Lantern Atlas</b></footer><div class="progress"></div>`);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: dir + 'frame-' + shot.id + '.png' });
    if (shot.id === 'moved') {
      for (let i = 0; i < 12; i++) {
        await page.locator('body>img').evaluate(
          async (img, src) => {
            img.src = src;
            await img.decode();
          },
          asset(dir + 'drag-' + i + '.png')
        );
        await page.screenshot({ path: dir + 'move-' + i + '.png' });
      }
    }
  }

  await page.setViewportSize({ width: 72, height: 74 });
  await page.setContent(
    `<style>body{margin:0;background:transparent}</style><svg viewBox="0 0 72 74"><circle cx="30" cy="30" r="22" fill="#ffc860" fill-opacity=".28" stroke-width="2" stroke="#ffd589"/><path d="M30 30 59 54 45 54 53 68 46 71 39 57 30 66Z" fill="#142127" stroke="white" stroke-width="3" stroke-linejoin="round"/></svg>`
  );
  await page.screenshot({ omitBackground: true, path: dir + 'pointer.png' });
} finally {
  await browser.close();
}

// Use the actual Windows captures, with captions and a pointer following the tested controls.
const files = ['ffconcat version 1.0'];
const xy = ['115', '120'];
let at = 0,
  lastPoint = [115, 120];
for (const shot of shots) {
  if (shot.id === 'moved') {
    files.push('file move-0.png', 'duration 1.2');
    for (let i = 1; i < 12; i++) files.push('file move-' + i + '.png', 'duration 0.12');
    files.push('file frame-moved.png', 'duration ' + (shot.duration - 2.52));
  } else files.push('file frame-' + shot.id + '.png', 'duration ' + shot.duration);
  const point = shot.point || lastPoint;
  for (let axis = 0; axis < 2; axis++) {
    const slide = shot.id === 'moved' ? [66, -99][axis] : 0;
    if (slide) xy[axis] += '+' + slide + '*clip((t-' + (at + 1.12).toFixed(2) + ')/1.32,0,1)';
    const delta = point[axis] - lastPoint[axis] - slide;
    if (delta)
      xy[axis] += '+' + delta + '*(1-cos(PI*clip((t-' + (at + 0.15).toFixed(2) + ')/0.78,0,1)))/2';
  }
  at += shot.duration;
  lastPoint = point;
}
files.push('file frame-' + shots.at(-1).id + '.png');
writeFileSync(dir + 'frames.txt', files.join('\n'));
execFileSync(
  ffmpeg.path,
  [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    dir + 'frames.txt',
    '-i',
    dir + 'pointer.png',
    '-filter_complex',
    `[0:v]fps=24[base];[base][1:v]overlay=x='${xy[0]}-30':y='${xy[1]}-30':enable='lt(t,${at - shots.at(-1).duration})':format=auto,format=yuv420p`,
    '-t',
    String(at),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-threads',
    '3',
    '-crf',
    '16',
    '-movflags',
    '+faststart',
    '-an',
    'portfolio/lantern-atlas.mp4'
  ],
  { stdio: 'inherit' }
);
console.log('Rendered', at, 'seconds of Windows captures and two portfolio covers.');
