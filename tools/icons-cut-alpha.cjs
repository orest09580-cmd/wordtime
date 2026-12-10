// Cuts transparent 2×2 icon sheets from ChatGPT into separate icons (2026-12-10, second icon set).
// node tools/icons-cut-alpha.cjs <folder with sheets> [outDir]   (needs sharp; run where sharp is installed)
// Sheet file names list the icons in order: «1-time-fire-exp-gift.webp» = top-left, top-right, bottom-left, bottom-right.
// Faint haze (alpha < 48) and shadows (half-transparent blobs) is dropped, specks far from the icon are removed, each icon is trimmed and saved 256 px.
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const [dir, out = 'public/icons'] = process.argv.slice(2);
const SIZE = 256;
(async () => {
  for (const file of fs.readdirSync(dir).filter((f) => /^\d+-.*\.(webp|png)$/.test(f)).sort()) {
    const names = file.replace(/\.(webp|png)$/, '').split('-').slice(1);
    const { data, info } = await sharp(path.join(dir, file)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, hw = Math.floor(W / 2), hh = Math.floor(H / 2);
    for (let q = 0; q < 4; q++) {
      const x0 = (q % 2) * hw, y0 = Math.floor(q / 2) * hh, w = q % 2 ? W - hw : hw, h = q < 2 ? hh : H - hh;
      const px = Buffer.alloc(w * h * 4);
      for (let y = 0; y < h; y++) data.copy(px, y * w * 4, ((y0 + y) * W + x0) * 4, ((y0 + y) * W + x0 + w) * 4);
      for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] < 48) px[i * 4 + 3] = 0;
      // keep blobs that are big, or near the biggest one (sound lines of the megaphone)
      const lab = new Int32Array(w * h).fill(-1), blobs = [];
      for (let s = 0; s < w * h; s++) {
        if (!px[s * 4 + 3] || lab[s] >= 0) continue;
        const b = { id: blobs.length, n: 0, x0: w, y0: h, x1: 0, y1: 0 }, st = [s]; lab[s] = b.id;
        while (st.length) {
          const i = st.pop(), x = i % w, y = (i / w) | 0; b.n++;
          if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
          for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1])
            if (j >= 0 && px[j * 4 + 3] && lab[j] < 0) { lab[j] = b.id; st.push(j); }
        }
        blobs.push(b);
      }
      // average opacity of a blob: shadows and haze are half-transparent, real parts are solid
      const sumA = new Float64Array(blobs.length);
      for (let i = 0; i < w * h; i++) if (lab[i] >= 0) sumA[lab[i]] += px[i * 4 + 3];
      const avgA = (b) => sumA[b.id] / b.n;
      const main = blobs.reduce((a, b) => (b.n > a.n ? b : a));
      const near = (b) => Math.max(main.x0 - b.x1, b.x0 - main.x1, main.y0 - b.y1, b.y0 - main.y1) < 80;
      const keep = new Set(blobs.filter((b) => b === main || (b.n > main.n * 0.01 && near(b) && avgA(b) > 150)).map((b) => b.id));
      for (let i = 0; i < w * h; i++) if (px[i * 4 + 3] && !keep.has(lab[i])) px[i * 4 + 3] = 0;
      await sharp(px, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 0 })
        .resize(SIZE, SIZE, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .webp({ quality: 90, alphaQuality: 100 }).toFile(path.join(out, `${names[q]}.webp`));
    }
    console.log(file, '→', names.join(', '));
  }
})();
