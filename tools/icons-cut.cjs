// Cuts the ChatGPT icon sheet (4 columns × 6 rows on solid green) into separate transparent icons.
// node tools/icons-cut.cjs <sheet> [outDir]   (needs sharp; run from a folder where sharp is installed)
// Background = pure-green pixels and green pixels connected to them (holes inside the key, bag, basket too),
// so greens that belong to an icon (checkmarks, the teal bolt) stay. Each icon is found as one blob, not cut by grid.
const sharp = require('sharp');
const NAMES = ['time', 'fire', 'exp', 'gift', 'parcel', 'basket', 'pie', 'quest', 'gem', 'key', 'power', 'boost',
  'shield', 'crown', 'snow', 'calendar', 'trophy', 'rocket', 'book', 'cap', 'bag', 'user', 'megaphone', 'heart'];
const [src, out = 'public/icons'] = process.argv.slice(2);
const SIZE = 144;
(async () => {
  const { data: px, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const k = (i) => px[i * 4 + 1] - Math.max(px[i * 4], px[i * 4 + 2]);
  const nb = (i) => { const x = i % W, r = []; if (x > 0) r.push(i - 1); if (x < W - 1) r.push(i + 1); if (i >= W) r.push(i - W); if (i < N - W) r.push(i + W); return r; };
  // 1) background
  const bg = new Uint8Array(N), st = [];
  for (let i = 0; i < N; i++) if (k(i) > 170) st.push(i);
  while (st.length) { const i = st.pop(); if (bg[i] || k(i) < 70) continue; bg[i] = 1; for (const j of nb(i)) if (!bg[j]) st.push(j); }
  // 2) soft edge + despill next to background
  for (let i = 0; i < N; i++) {
    if (bg[i]) { px[i * 4 + 3] = 0; continue; }
    if (!nb(i).some((j) => bg[j])) continue;
    const kk = k(i);
    if (kk > 10) { px[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (70 - kk) / 60))); px[i * 4 + 1] = Math.max(px[i * 4], px[i * 4 + 2]); }
  }
  // 3) blobs of icon pixels
  const lab = new Int32Array(N).fill(-1), blobs = [];
  for (let s = 0; s < N; s++) {
    if (bg[s] || lab[s] >= 0) continue;
    const b = { n: 0, x0: W, y0: H, x1: 0, y1: 0, id: blobs.length }; const q = [s]; lab[s] = b.id;
    while (q.length) {
      const i = q.pop(), x = i % W, y = (i / W) | 0; b.n++;
      if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      for (const j of nb(i)) if (!bg[j] && lab[j] < 0) { lab[j] = b.id; q.push(j); }
    }
    blobs.push(b);
  }
  const big = blobs.filter((b) => b.n > 1500).sort((a, b) => b.n - a.n).slice(0, 24);
  if (big.length !== 24) throw new Error('found ' + big.length + ' icons');
  // small bits (sound lines, sparkles) join the nearest big icon
  for (const b of blobs) {
    if (big.includes(b) || b.n < 30) continue;
    const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2;
    let best = null, d = 1e9;
    for (const g of big) { const dx = Math.max(g.x0 - cx, 0, cx - g.x1), dy = Math.max(g.y0 - cy, 0, cy - g.y1), dd = Math.hypot(dx, dy); if (dd < d) { d = dd; best = g; } }
    if (d < 40) { (best.extra ??= []).push(b.id); best.x0 = Math.min(best.x0, b.x0); best.y0 = Math.min(best.y0, b.y0); best.x1 = Math.max(best.x1, b.x1); best.y1 = Math.max(best.y1, b.y1); }
  }
  // order: rows by center y, then x
  big.sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
  const rows = []; for (let r = 0; r < 6; r++) rows.push(big.slice(r * 4, r * 4 + 4).sort((a, b) => a.x0 - b.x0));
  const order = rows.flat();
  for (let n = 0; n < 24; n++) {
    const g = order[n], keep = new Set([g.id, ...(g.extra ?? [])]);
    const w = g.x1 - g.x0 + 1, h = g.y1 - g.y0 + 1, buf = Buffer.alloc(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (g.y0 + y) * W + g.x0 + x, o = (y * w + x) * 4;
      if (!keep.has(lab[i])) continue;
      buf[o] = px[i * 4]; buf[o + 1] = px[i * 4 + 1]; buf[o + 2] = px[i * 4 + 2]; buf[o + 3] = px[i * 4 + 3];
    }
    await sharp(buf, { raw: { width: w, height: h, channels: 4 } })
      .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 88, alphaQuality: 95 }).toFile(`${out}/${NAMES[n]}.webp`);
  }
  console.log('done', order.length);
})();
