// One-off tool: extracts <style> from the legacy v9 pages and scopes it to `.pg-<page>`
// so every page keeps its exact look without leaking styles into other pages.
// Usage: node tools/scope-legacy-css.mjs <legacy dir> <out dir>
import fs from 'node:fs';
import path from 'node:path';
import postcss from 'postcss';

const [, , srcDir, outDir] = process.argv;
const pages = fs.readdirSync(srcDir).filter((f) => f.endsWith('.html'));

for (const file of pages) {
  const name = path.basename(file, '.html').replace(/_/g, '-');
  const scope = `.pg-${name}`;
  const html = fs.readFileSync(path.join(srcDir, file), 'utf8');
  const css = [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
  const root = postcss.parse(css);
  const kf = new Map();

  root.walkAtRules(/keyframes$/, (at) => {
    const renamed = `${name}__${at.params}`;
    kf.set(at.params, renamed);
    at.params = renamed;
  });

  root.walkRules((rule) => {
    if (rule.parent?.type === 'atrule' && /keyframes$/.test(rule.parent.name)) return;
    // `html { ... }` is global (src/styles/global.css); drop it from page styles.
    const kept = rule.selectors.filter((s) => s.trim() !== 'html');
    if (kept.length === 0) { rule.remove(); return; }
    rule.selectors = kept.map((sel) => {
      const s = sel.trim();
      if (s === ':root' || s === 'html' || s === 'body' || s === 'html, body') return scope;
      if (s.startsWith('body')) return scope + s.slice(4);
      if (s.startsWith('html')) return scope + s.slice(4);
      if (s === '*') return `${scope}, ${scope} *`;
      if (s.startsWith('*')) return `${scope} ${s}`;
      return `${scope} ${s}`;
    });
  });

  root.walkDecls(/^(animation|animation-name)$/, (d) => {
    for (const [from, to] of kf) d.value = d.value.replace(new RegExp(`(^|[\\s,])${from}(?=$|[\\s,])`, 'g'), `$1${to}`);
  });

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, `${name}.css`), `/* Scoped from legacy ${file}. */\n${root.toString().trim()}\n`);
  console.log(`${file} -> ${name}.css (${kf.size} keyframes)`);
}
