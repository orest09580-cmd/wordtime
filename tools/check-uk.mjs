// Checks the Ukrainian story texts: every {ru, uk} pair must have a uk text without Russian-only letters (ы э ъ ё),
// (Words that are the same in both languages, like «вода», are fine and not reported.)
// Run from wordtime-web: node tools/check-uk.mjs
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const mods = ['/src/story/content.ts'];
const bad = [];
const seen = new WeakSet();
function walk(v, where) {
  if (!v || typeof v !== 'object' || seen.has(v)) return;
  seen.add(v);
  if (typeof v.ru === 'string') {
    const uk = v.uk;
    if (typeof uk !== 'string' || !uk.trim()) bad.push(`нет перевода   | ${where} | ${v.ru}`);
    else if (/[ыэъё]/i.test(uk)) bad.push(`русские буквы | ${where} | ${uk}`);
  }
  for (const [k, x] of Object.entries(v)) walk(x, /^\d+$/.test(k) ? where : `${where}.${k}`);
}
for (const m of mods) {
  const mod = await server.ssrLoadModule(m);
  for (const [k, v] of Object.entries(mod)) walk(v, k);
}
await server.close();
console.log(bad.length ? bad.join('\n') : 'Украинский в историях: всё на месте');
