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

// Parcels with everything inside (migration 032): open many, count what falls out, check the story save changed.
await db.exec(`update public.players set cases = '{"normal": 300, "stylish": 300, "premium": 300}'`);
for (const t of ['normal', 'stylish', 'premium']) {
  const got = {};
  for (let i = 0; i < 300; i++) {
    const r = await q(`select public.open_case('${t}') as r`);
    if (typeof r === 'string') { console.log('open_case ERR', r); break; }
    const k = r[0].r.rewardType; got[k] = (got[k] ?? 0) + 1;
  }
  console.log('parcel', t, JSON.stringify(got));
}
console.log('after parcels', JSON.stringify((await q(`select keys, meters->'food' food, meters->'money' money, meters->'sus' sus from public.story_saves`))[0]),
  JSON.stringify((await q(`select cases, story_power_credit, story_boost_until is not null b, keys_boost_until is not null kb from public.players`))[0]));

// Audit fixes (migration 033): story prizes in the reward log; the prologue call is counted.
console.log('ledger story prizes', JSON.stringify(await q(`select currency, count(*)::int n, sum(delta)::int total from public.ledger where reason = 'open_case' and currency in ('keys','food','money','sus') group by 1 order by 1`)));
await q(`select public.story_track('c1e0', 'open', 0, 12)`); await q(`select public.story_track('zzz', 'open', 0, 12)`);
console.log('track prologue', JSON.stringify(await q(`select ep, kind from public.story_events order by id`)));

// Channel quest (migration 031): pays once.
const ch1 = await q(`select public.internal_channel_reward('${uid}') as r`);
console.log('channel quest', typeof ch1 === 'string' ? ch1 : JSON.stringify({ coins: ch1[0].r.coins, drinks: ch1[0].r.drinks, claimed: ch1[0].r.player.claimed_quests }));
console.log('channel quest again', await q(`select public.internal_channel_reward('${uid}') as r`));
