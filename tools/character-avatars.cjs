// Needs sharp: run from a folder where `npm i sharp` was done, with SRC pointing to the pictures from Orest.
// Makes the story avatars (square 320 px webp, rounded by CSS) from the character pictures Orest generated.
// The purple glow of the picture is kept; the white fog at the edges stays outside the crop.
// The grandson came on white: the white touching the border is removed and a purple glow is put behind him.
const sharp = require('sharp');
const fs = require('fs');
const SRC = 'C:/Users/PC/AppData/Local/Temp/claude/018605ae9618d0b1/4e1d1ea2-4f39-4613-863a-bc56965aa4ab/images/';
const MKT = 'E:/Проекты/newwordtime/marketing/characters/';
const OUT = 'E:/Проекты/newwordtime/wordtime-web/public/story/';
// [file, name, crop centre x, centre y, size] in the 1254 px picture
const LIST = [
  ['9.webp', 'gary', 640, 340, 660],
  ['10.webp', 'rusty', 620, 460, 860],
  ['11.webp', 'clerk', 600, 480, 860],
  ['12.webp', 'penny', 700, 500, 880],
  ['13.webp', 'albert', 600, 520, 900],
  ['14.webp', 'ash', 600, 480, 900],
  ['15.webp', 'me', 620, 480, 860],
];
const purple = (n) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${n}" height="${n}">
  <defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#C03BF5"/><stop offset="0.55" stop-color="#8E1FD8"/><stop offset="1" stop-color="#5B12A8"/></radialGradient></defs>
  <rect width="${n}" height="${n}" fill="url(#g)"/></svg>`);

async function cutWhite(file) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  const seen = new Uint8Array(w * h);
  const stack = [];
  const white = (i) => data[i * 4] > 232 && data[i * 4 + 1] > 232 && data[i * 4 + 2] > 232;
  for (let x = 0; x < w; x++) { stack.push(x, (h - 1) * w + x); }
  for (let y = 0; y < h; y++) { stack.push(y * w, y * w + w - 1); }
  while (stack.length) {
    const i = stack.pop();
    if (seen[i] || !white(i)) continue;
    seen[i] = 1;
    data[i * 4 + 3] = 0;
    const x = i % w, y = (i / w) | 0;
    if (x > 0) stack.push(i - 1); if (x < w - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - w); if (y < h - 1) stack.push(i + w);
  }
  // soften the edge: pixels next to removed ones that are light get half transparency
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) continue;
    const x = i % w, y = (i / w) | 0;
    const near = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (y > 0 && seen[i - w]) || (y < h - 1 && seen[i + w]);
    if (near && data[i * 4] > 200 && data[i * 4 + 1] > 200 && data[i * 4 + 2] > 200) data[i * 4 + 3] = 110;
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).png().toBuffer();
}

(async () => {
  fs.mkdirSync(MKT, { recursive: true });
  for (const [file, name, cx, cy, size] of LIST) {
    const src = SRC + file;
    fs.copyFileSync(src, `${MKT}${name}-original.webp`);
    const meta = await sharp(src).metadata();
    const k = meta.width / 1254;
    const s = Math.round(size * k);
    const left = Math.max(0, Math.min(meta.width - s, Math.round(cx * k - s / 2)));
    const top = Math.max(0, Math.min(meta.height - s, Math.round(cy * k - s / 2)));
    let img = sharp(src);
    if (name === 'me') {
      const cut = await cutWhite(src);
      const full = await sharp(purple(meta.width)).composite([{ input: cut }]).png().toBuffer();
      img = sharp(full);
    }
    await img.extract({ left, top, width: s, height: s }).resize(320, 320).webp({ quality: 84 }).toFile(`${OUT}${name}-face.webp`);
    console.log(name, `${OUT}${name}-face.webp`);
  }
})();
