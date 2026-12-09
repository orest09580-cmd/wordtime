// Collects every English phrase the story speaks into tools/voice/phrases.json. Run from wordtime-web: node tools/voice/collect.mjs
import { createServer } from 'vite';
import fs from 'fs';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { CHAPTERS, JOB_WORDS } = await server.ssrLoadModule('/src/story/content.ts');
const { voiceKey, voiceText } = await server.ssrLoadModule('/src/lib/voiceKey.ts');
await server.close();

const out = new Map();
const add = (t) => { if (typeof t !== 'string' || !/[a-z]/i.test(t)) return; const text = voiceText(t); if (text) out.set(voiceKey(text), text); };
const label = (l) => (typeof l === 'string' ? l : l?.ru);

function walk(x) {
  if (Array.isArray(x)) return x.forEach(walk);
  if (!x || typeof x !== 'object') return;
  switch (x.k) {
    case 'en': add(x.en); break;
    case 'sign': add(String(x.en ?? '').replace(/\n/g, '. ')); break;
    case 'learn': (x.words ?? []).forEach((w) => add(w.en)); break;
    case 'write': add(x.answer?.[0]); break;
    case 'pick': add(x.audio); break;
    case 'build': { const j = (x.answer ?? []).join(' '); add(/[.?!]$/.test(j) ? j : `${j}.`); break; }
    case 'choice': (x.options ?? []).forEach((o) => { if (o.en) add(label(o.label)); }); break;
  }
  Object.values(x).forEach(walk);
}
walk(CHAPTERS);
JOB_WORDS.forEach((w) => { add(`${w.en}, please!`); add(w.en); });
add('Hello! Nice to meet you.');

const list = [...out].map(([key, text]) => ({ key, text })).sort((a, b) => a.key.localeCompare(b.key));
fs.writeFileSync('tools/voice/phrases.json', JSON.stringify(list, null, 1));
console.log('phrases:', list.length, 'chars:', list.reduce((n, p) => n + p.text.length, 0));
