// Prints an SQL query that lists interface texts with no Ukrainian (or Russian) row in public.ui_strings.
// Run from wordtime-web: node tools/ui-keys-sql.mjs  → paste the output into the Supabase SQL Editor and press Run.
// Keys built at run time (like `${m.key}_title`) are not found by this scan; check those by hand.
import fs from 'node:fs';
import path from 'node:path';
const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p); else if (/\.tsx?$/.test(e.name)) files.push(p);
  }
})('src');
const keys = new Map();
const res = [/\bt\(\s*['"`]([a-z0-9_.]+)['"`]/gi, /<T\s+k=["']([a-z0-9_.]+)["']/gi, /\bkey:\s*'([a-z0-9_]+)'/g];
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const re of res) for (const m of s.matchAll(re)) if (!keys.has(m[1])) keys.set(m[1], `${f.split(path.sep).join('/')}:${s.slice(0, m.index).split('\n').length}`);
}
const rows = [...keys].map(([k, w]) => `('${k}', '${w}')`).join(',\n  ');
console.log(`with k(key, used_in) as (values\n  ${rows})
select k.key, k.used_in,
  not exists (select 1 from public.ui_strings u where u.key = k.key and u.lang = 'uk') as no_uk,
  not exists (select 1 from public.ui_strings u where u.key = k.key and u.lang = 'ru') as no_ru
from k
where not exists (select 1 from public.ui_strings u where u.key = k.key and u.lang = 'uk')
order by k.used_in;`);
