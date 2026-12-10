// Turns the background-free pictures into the game files public/story/<name>.webp:
// trims empty space, cleans the reddish/whitish fringe the purple fog left, fades the bottom of the bust out softly.
const sharp = require('sharp');
const M = 'E:/Проекты/newwordtime/marketing/characters/';
const O = 'E:/Проекты/newwordtime/wordtime-web/public/story/';
const NAMES = ['me', 'ash', 'albert', 'penny', 'clerk', 'rusty', 'gary'];
const FADE = { gary: 0 }; // the pigeon stands on his feet: no fade

(async () => {
  for (const name of NAMES) {
    const trimmed = await sharp(`${M}${name}-cut.png`).trim({ threshold: 1 }).png().toBuffer();
    const { data, info } = await sharp(trimmed).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const { width: w, height: h } = info;
    const fade = FADE[name] ?? 0.16;
    const start = h * (1 - fade);
    for (let y = 0; y < h; y++) {
      const k = fade && y > start ? Math.max(0, 1 - (y - start) / (h - start)) : 1;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let a = data[i + 3];
        // half-transparent edge pixels that are strongly red or near white come from the fog: drop them
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (a < 230 && ((r > 170 && g < 110 && b < 120) || (r > 215 && g > 215 && b > 215))) a = 0;
        if (a < 24) a = 0;
        data[i + 3] = Math.round(a * k * k);
      }
    }
    await sharp(data, { raw: { width: w, height: h, channels: 4 } }).trim({ threshold: 1 })
      .resize({ width: 560, height: 560, fit: 'inside' }).webp({ quality: 86, alphaQuality: 90 }).toFile(`${O}${name}.webp`);
    console.log('ok', name);
  }
})();
