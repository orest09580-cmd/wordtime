// Collects every English phrase the story speaks into tools/voice/phrases.json. Run from wordtime-web: node tools/voice/collect.mjs
import { createServer } from 'vite';
import fs from 'fs';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { CHAPTERS, JOB_WORDS, PROLOGUE } = await server.ssrLoadModule('/src/story/content.ts');
const { voiceKey, voiceText } = await server.ssrLoadModule('/src/lib/voiceKey.ts');
const { voiceOf } = await server.ssrLoadModule('/src/story/voices.ts');
await server.close();

const out = new Map();
// Each phrase is recorded in the voice of whoever says it (src/story/voices.ts).
const add = (t, voice = 'f') => { if (typeof t !== 'string' || !/[a-z0-9]/i.test(t)) return; const text = voiceText(t); if (text) out.set(voiceKey(text, voice), { text, voice }); };
const label = (l) => (typeof l === 'string' ? l : l?.ru);

function walk(x) {
  if (Array.isArray(x)) return x.forEach(walk);
  if (!x || typeof x !== 'object') return;
  switch (x.k) {
    case 'en': add(x.en, voiceOf(x.who)); break;
    case 'sign': add(String(x.en ?? '').replace(/\n/g, '. ')); break;
    case 'learn': (x.words ?? []).forEach((w) => add(w.en)); break;
    case 'write': add(x.answer?.[0], voiceOf('me')); break;
    case 'pick': add(x.audio, voiceOf(x.who ?? 'customer')); add(x.speak, voiceOf('me')); break;
    case 'build': { const j = (x.answer ?? []).join(' '); add(/[.?!]$/.test(j) ? j : `${j}.`, voiceOf('me')); break; }
    case 'choice': (x.options ?? []).forEach((o) => { if (o.en) add(label(o.label), voiceOf('me')); }); break;
  }
  Object.values(x).forEach(walk);
}
walk(CHAPTERS);
walk(PROLOGUE); // «Звонок бабули» before chapter 1 (src/story/prologue.ts)
JOB_WORDS.forEach((w) => { add(`${w.en}, please!`, 'customer'); add(`${w.en}, please!`, 'customer_f'); add(w.en); });
add('Hello! Nice to meet you.');
add('Go away, Gary!', 'me'); // «Срок годности»: chasing Gary away (src/story/Expiry.tsx)

const list = [...out].map(([key, v]) => ({ key, ...v })).sort((a, b) => a.key.localeCompare(b.key));
fs.writeFileSync('tools/voice/phrases.json', JSON.stringify(list, null, 1));
console.log('phrases:', list.length, 'voices:', new Set(list.map((p) => p.voice)).size, 'chars:', list.reduce((n, p) => n + p.text.length, 0));
