// Uso: node pixelmatch.mjs a.png b.png diff.png [--masks masks.json] [--threshold 0.1]
//   masks.json: [[x,y,w,h], ...] in px dell'immagine. Self-test: node pixelmatch.mjs --selftest
import fs from 'node:fs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

export function compare(a, b, { masks = [], threshold = 0.1 } = {}) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`dimensioni diverse: ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  for (const [x, y, w, h] of masks) for (const img of [a, b])
    for (let j = y; j < Math.min(y + h, img.height); j++) for (let i = x; i < Math.min(x + w, img.width); i++) {
      const k = (j * img.width + i) * 4; img.data[k] = 255; img.data[k + 1] = 0; img.data[k + 2] = 255; img.data[k + 3] = 255;
    }
  const diff = new PNG({ width: a.width, height: a.height });
  const n = pixelmatch(a.data, b.data, diff.data, a.width, a.height, { threshold });
  return { diff, pct: (100 * n) / (a.width * a.height) };
}

if (process.argv[2] === '--selftest') {
  const img = new PNG({ width: 10, height: 10 }); img.data.fill(200);
  const copy = PNG.sync.read(PNG.sync.write(img));
  const r = compare(img, copy);
  if (r.pct !== 0) throw new Error('self-test fallito');
  console.log('self-test ok: 0.00%');
} else if (process.argv[1].endsWith('pixelmatch.mjs')) {
  const [a, b, out] = process.argv.slice(2).filter((x, i, arr) => !x.startsWith('--') && !arr[i - 1]?.startsWith('--'));
  const o = {}; const v = process.argv.slice(2);
  if (v.includes('--masks')) o.masks = JSON.parse(fs.readFileSync(v[v.indexOf('--masks') + 1], 'utf8'));
  if (v.includes('--threshold')) o.threshold = Number(v[v.indexOf('--threshold') + 1]);
  const { diff, pct } = compare(PNG.sync.read(fs.readFileSync(a)), PNG.sync.read(fs.readFileSync(b)), o);
  fs.writeFileSync(out, PNG.sync.write(diff));
  console.log(pct.toFixed(3) + '% pixel diversi');
}
