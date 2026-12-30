import map from '../assets/bellwater.png';
import { clamp, type PublicPin } from './atlas.ts';

const width = 1800,
  mapHeight = 1200;
const serif = '"Crimson Pro Variable", Georgia, serif';
const sans = '"DM Sans Variable", sans-serif';
const ink = '#172e32',
  gold = '#c09249',
  cream = '#fbf2db';

function lines(ctx: CanvasRenderingContext2D, text: string, max: number) {
  const output: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (ctx.measureText(next).width <= max) {
        line = next;
        continue;
      }
      if (line) output.push(line);
      line = '';
      for (const char of word) {
        if (ctx.measureText(line + char).width > max) {
          output.push(line);
          line = '';
        }
        line += char;
      }
    }
    output.push(line);
  }
  return output;
}

function badge(ctx: CanvasRenderingContext2D, n: number, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = ink;
  ctx.strokeStyle = cream;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, 2 * Math.PI);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = cream;
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px ' + sans;
  ctx.fillText(String(n), 0, 12, 50);
  ctx.restore();
}

// This canvas is built from scratch at a fixed size, independent of viewport or zoom.
export async function handout(locations: PublicPin[]) {
  const image = new Image();
  image.src = map;
  await Promise.all([
    image.decode(),
    document.fonts.load('600 54px ' + serif),
    document.fonts.load('400 32px ' + sans),
    document.fonts.load('bold 34px ' + sans)
  ]);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const head = '600 48px ' + serif;
  const body = '400 34px ' + sans;
  const rows = locations.map((p) => {
    ctx.font = head;
    const name = lines(ctx, p.name, width - 252);
    ctx.font = body;
    const caption = p.caption ? lines(ctx, p.caption, width - 252) : [];
    return { ...p, name, caption, height: 64 + name.length * 52 + caption.length * 46 };
  });
  const height =
    mapHeight + (rows.length ? 180 : 137) + rows.reduce((sum, row) => sum + row.height, 0);
  if (height > 16000)
    throw new Error(
      'This handout is too long for one PNG. Shorten the public captions or hide a few pins.'
    );
  canvas.height = height;
  ctx.fillStyle = cream;
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, mapHeight);
  for (const p of locations) {
    ctx.save();
    ctx.shadowBlur = 11;
    ctx.shadowOffsetY = 4;
    ctx.shadowColor = '#12221e99';
    badge(
      ctx,
      p.number,
      clamp(p.x * width, 36, width - 36),
      clamp(p.y * mapHeight, 36, mapHeight - 36)
    );
    ctx.restore();
  }
  ctx.fillStyle = ink;
  ctx.fillRect(0, mapHeight, width, 137);
  ctx.fillStyle = gold;
  ctx.fillRect(0, mapHeight, width, 6);
  ctx.fillStyle = cream;
  ctx.font = '600 84px ' + serif;
  ctx.fillText('Bellwater', 68, mapHeight + 95);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2c786';
  ctx.font = 'bold 26px ' + sans;
  ctx.letterSpacing = '5px';
  ctx.fillText('LANTERN ATLAS', width - 66, mapHeight + 83);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
  let top = mapHeight + 147;
  rows.forEach(({ number, name, caption, height }, i) => {
    if (i) {
      ctx.fillStyle = '#d8c8a8';
      ctx.fillRect(68, top, width - 136, 2);
    }
    badge(ctx, number, 103, top + 65);
    ctx.fillStyle = ink;
    ctx.font = head;
    let y = top + 78;
    for (const line of name) {
      ctx.fillText(line, 170, y);
      y += 52;
    }
    ctx.font = body;
    for (const line of caption) {
      ctx.fillText(line, 170, y);
      y += 46;
    }
    top += height;
  });
  return canvas;
}
