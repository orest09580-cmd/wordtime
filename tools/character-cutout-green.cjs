// Cuts a character out of a solid green (#00FF00) background: green-dominant pixels become see-through,
// the green tint left on edges is removed, the bottom of the bust fades out like the others.
// node green.cjs <name>   (reads marketing/characters/<name>-original.webp, writes public/story/<name>.webp)
const sharp = require('sharp');
const name = process.argv[2];
const SRC = `E:/Проекты/newwordtime/marketing/characters/${name}-original.webp`;
const OUT = `E:/Проекты/newwordtime/wordtime-web/public/story/${name}.webp`;
(async () => {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  for (let i = 0; i < w * h; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
    const k = g - Math.max(r, b); // how much greener than the rest
    let a = 255;
    if (k > 90) a = 0;
    else if (k > 25) a = Math.round(255 * (90 - k) / 65);
    if (k > 0) data[i * 4 + 1] = Math.max(r, b); // despill: no green halo
    data[i * 4 + 3] = a;
  }
  const fade = 0.16, start = h * (1 - fade);
  for (let y = Math.floor(start); y < h; y++) {
    const m = Math.max(0, 1 - (y - start) / (h - start));
    for (let x = 0; x < w; x++) data[(y * w + x) * 4 + 3] = Math.round(data[(y * w + x) * 4 + 3] * m * m);
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 1 })
    .resize({ width: 560, height: 560, fit: 'inside' }).webp({ quality: 86, alphaQuality: 90 }).toFile(OUT);
  const prev = await sharp(OUT).resize({ width: 300 }).toBuffer();
  await sharp({ create: { width: 640, height: 330, channels: 4, background: '#f3f0fa' } })
    .composite([{ input: await sharp({ create: { width: 320, height: 330, channels: 4, background: '#14111c' } }).png().toBuffer(), left: 320, top: 0 },
      { input: prev, left: 10, top: 15 }, { input: prev, left: 330, top: 15 }]).png().toFile(`${name}-check.png`);
})();
