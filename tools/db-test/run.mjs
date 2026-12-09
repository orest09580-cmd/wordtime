// Runs every migration in an embedded Postgres (PGlite) and checks the story save functions.
// From wordtime-web: cd tools/db-test && npm i (once), then: node tools/db-test/run.mjs supabase
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { citext } from '@electric-sql/pglite/contrib/citext';
import fs from 'fs';
const dir = process.argv[2];
const db = new PGlite({ extensions: { pgcrypto, citext } });
await db.exec('create schema if not exists extensions; create extension if not exists citext schema extensions; create extension if not exists pgcrypto schema extensions;');
const files = [dir + '/tests/00_supabase_stub.sql', ...fs.readdirSync(dir + '/migrations').sort().filter((f) => !/copy_legacy_data|import_legacy/.test(f)).map((f) => dir + '/migrations/' + f)];
await db.exec(`create table if not exists public.used_promocodes (username text, code text);
 create schema if not exists vault; create schema if not exists cron; create or replace function cron.schedule(a text, b text, c text) returns bigint language sql as 'select 1::bigint'; create or replace function cron.unschedule(a text) returns boolean language sql as 'select true'; create table if not exists vault.decrypted_secrets (name text, decrypted_secret text);
 create table if not exists public.promo_codes (code text);
 create table if not exists public.live_feed (id serial);
 create table if not exists public.user_progress (id serial);`);
for (const f of files) {
  try { let sql = fs.readFileSync(f, 'utf8').replace(/create extension if not exists (pg_cron|pg_net)[^;]*;/gi, '').replace(/select cron.schedule([sS]*?$cron$);/g, ''); await db.exec(sql); } catch (e) { console.log('FAIL', f.split('/').pop(), e.message); process.exit(1); }
}
console.log('migrations ok:', files.length);
const q = async (sql) => { try { const r = await db.query(sql); return r.rows; } catch (e) { return 'ERR ' + e.message; } };
const uid = '11111111-1111-1111-1111-111111111111';
console.log(await q(`insert into auth.users(id) values ('${uid}')`));
console.log(await q(`insert into public.players(id, username, tg_id, story_eps) values ('${uid}', 'orest', 603628462, 2) returning id`));
await db.exec(`set request.jwt.claim.sub = '${uid}'`);
const call = async (sql) => { const r = await q(`select ${sql} as r`); return typeof r === 'string' ? r : JSON.stringify(r[0].r?.story ?? r[0].r) + (r[0].r?.story_keys !== undefined ? ` keys+${r[0].r.story_keys} power+${r[0].r.story_power}` : ''); };
console.log('sync import', await call(`public.story_sync('{"money": 40, "keys": 999, "health": 300, "flags":["a"]}')`));
console.log('start c1e4 (locked)', await call(`public.story_start('c1e4')`));
console.log('start c1e3 no keys', await call(`public.story_start('c1e3')`));
console.log('lesson', await call(`public.finish_tower(10, 20)`));
await db.exec(`update public.players set stats = stats - 't'`);
console.log('lesson2', await call(`public.finish_tower(10, 20)`));
console.log('start c1e3', await call(`public.story_start('c1e3')`));
console.log('finish too fast', await call(`public.story_finish('c1e3', '{"money": 60}')`));
await db.exec(`update public.story_saves set ep_started_at = now() - interval '1 minute'`);
console.log('finish', await call(`public.story_finish('c1e3', '{"money": 60}')`));
console.log('eps', await q(`select story_eps from public.players`));
console.log('finish again (not started)', await call(`public.story_finish('c1e4', '{}')`));
await db.exec(`update public.story_saves set power = 20, seen_at = now() - interval '13 minutes'`);
console.log('away 13 min (+20%)', await call(`public.story_sync()`));
await db.exec(`update public.players set story_power_credit = 50`);
console.log('credit +50', await call(`public.story_sync()`));
console.log('dev refill', await call(`public.story_dev_refill()`));
console.log('fail no ep', await call(`public.story_fail()`));
