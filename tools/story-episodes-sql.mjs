// Prints the SQL rows of wt_private.story_episodes (id, order, power cost, keys) from the story content.
// Run from wordtime-web: node tools/story-episodes-sql.mjs   — paste the output into a migration when chapters change.
import { createServer } from 'vite';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const { ALL_EPISODES } = await server.ssrLoadModule('/src/story/content.ts');
await server.close();
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
console.log(ALL_EPISODES.map((e, i) => `  (${q(e.id)}, ${i + 1}, ${e.cost ?? 25}, ${e.needKeys ?? 0}, ${e.needMoney ?? 0})`).join(',\n'));
