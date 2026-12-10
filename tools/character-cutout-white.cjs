// The grandson came on plain white: only the white touching the picture border is removed, the rest is the original.
const sharp = require('sharp');
const SRC = 'E:/Проекты/newwordtime/marketing/characters/me-original.webp';
const OUT = 'E:/Проекты/newwordtime/wordtime-web/public/story/me.webp';
(async () => {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const seen = new Uint8Array(w * h);
  const white = (i) => data[i * 4] > 228 && data[i * 4 + 1] > 228 && data[i * 4 + 2] > 228;
  const st = [];
  for (let x = 0; x < w; x++) st.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) st.push(y * w, y * w + w - 1);
  while (st.length) {
    const i = st.pop();
    if (seen[i] || !white(i)) continue;
    seen[i] = 1; data[i * 4 + 3] = 0;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) st.push(i - 1); if (x < w - 1) st.push(i + 1); if (y > 0) st.push(i - w); if (y < h - 1) st.push(i + w);
  }
  // soft edge: light pixels next to the removed white become see-through in proportion to how light they are
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) continue;
    const x = i % w, y = (i / w) | 0;
    const near = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (y > 0 && seen[i - w]) || (y < h - 1 && seen[i + w]);
    if (!near) continue;
    const l = Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
    if (l > 170) data[i * 4 + 3] = Math.round(255 * (255 - l) / 85);
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 1 })
    .resize({ width: 560, height: 560, fit: 'inside' }).webp({ quality: 86, alphaQuality: 90 }).toFile(OUT);
  const prev = await sharp(OUT).resize({ width: 300 }).toBuffer();
  await sharp({ create: { width: 640, height: 340, channels: 4, background: '#f3f0fa' } })
    .composite([{ input: prev, left: 10, top: 20 }, { input: await sharp({ create: { width: 310, height: 340, channels: 4, background: '#14111c' } }).png().toBuffer(), left: 330, top: 0 }, { input: prev, left: 335, top: 20 }])
    .png().toFile('me-check.png');
})();
