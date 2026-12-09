// auth-telegram: exchanges Telegram Mini App initData for a Supabase session.
//
// POST { initData }                                      -> login (creates the player on first visit)
// POST { initData, action: "link_legacy", username, password }
//                                                        -> attach an old login/password account
//
// Secrets: TELEGRAM_BOT_TOKEN (set in Edge Function secrets).
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { validateInitData, type TelegramUser } from "../_shared/telegram.ts";
import { legacyToPlayer, legacyToProgress, type LegacyRow } from "../_shared/legacy.ts";

const BOT_TOKEN = (Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").trim();
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

// Progress from the old site is no longer carried over (full reset on 2026-12-08).
const IMPORT_LEGACY = false;

const REF_INVITER_BONUS = 300;
const REF_NEW_PLAYER_BONUS = 100;
const APP_URL = Deno.env.get("BOT_APP_URL") ?? "https://t.me/WordTimes_bot/app";

// Closed beta: a new account is created only for someone who opened the game through the developer's referral link
// (start_param "r<tg id>"). Players who already have an account keep playing. Set BETA_CLOSED to false to open the game.
const BETA_CLOSED = true;
const BETA_INVITER_TG = 603628462;
const betaAllowed = (tgId: number, startParam?: string) =>
  !BETA_CLOSED || tgId === BETA_INVITER_TG || startParam === `r${BETA_INVITER_TG}`;

const emailFor = (tgId: number) => `tg${tgId}@telegram.wordtime.app`;

/** Strips zero-width/control chars, collapses spaces, trims to 32 chars. */
function cleanName(raw: string | undefined | null): string {
  const s = (raw ?? "")
    .replace(/[\u200B-\u200D\uFEFF\p{Cc}]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 32)
    .trim();
  return s.length >= 2 ? s : "";
}

async function uniqueUsername(base: string): Promise<string> {
  const root = base.slice(0, 28);
  for (let i = 0; i < 50; i++) {
    const candidate = i === 0 ? root : `${root}_${i + 1}`;
    const { data } = await admin.from("players").select("id").ilike("username", candidate).maybeSingle();
    if (!data) return candidate;
  }
  return `${root.slice(0, 20)}_${crypto.randomUUID().slice(0, 6)}`;
}

async function getOrCreateAuthUser(tg: TelegramUser): Promise<string> {
  const email = emailFor(tg.id);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    email_confirm: true,
    user_metadata: { tg_id: tg.id, tg_username: tg.username ?? null },
  });
  if (data?.user) return data.user.id;

  // Already exists (e.g. an earlier attempt failed after creating the user).
  const { data: existing, error: rpcErr } = await admin.rpc("internal_auth_user_id", { p_email: email });
  if (rpcErr || !existing) throw new Error(`auth user: ${error?.message ?? rpcErr?.message}`);
  return existing as string;
}

async function createPlayer(tg: TelegramUser, startParam?: string) {
  const authId = await getOrCreateAuthUser(tg);

  // 1. Returning player from the old site: import their progress.
  const { data: legacy } = IMPORT_LEGACY
    ? await admin.from("user_progress").select("*").eq("tg_id", tg.id).maybeSingle()
    : { data: null };

  if (legacy) {
    const row = legacy as LegacyRow;
    const username = await uniqueUsername(cleanName(row.username) || `player${tg.id}`);
    const { error } = await admin.from("players").insert({
      id: authId,
      tg_id: tg.id,
      username,
      photo_url: tg.photo_url ?? null,
      ...legacyToPlayer(row),
    });
    if (error) throw error;
    const progress = legacyToProgress(row).map((p) => ({ ...p, player_id: authId }));
    if (progress.length) await admin.from("player_progress").upsert(progress);
    await admin.rpc("internal_import_legacy_promos", { p_player: authId, p_legacy_username: row.username });
    return { id: authId, imported: true };
  }

  // 2. Brand-new player.
  const base = cleanName(tg.username) || cleanName([tg.first_name, tg.last_name].filter(Boolean).join(" ")) ||
    `player${tg.id}`;
  const username = await uniqueUsername(base);
  // Interface texts exist in ru/uk; an English speaker gets English translations and learns Norwegian.
  const code = tg.language_code ?? "";
  const uiLang = code === "uk" ? "uk" : "ru";
  const nativeLang = code === "uk" ? "uk" : code === "en" ? "en" : "ru";
  const targetLang = nativeLang === "en" ? "nb" : "en";

  let inviter: Inviter | null = null;
  // Referral links: "r<telegram id>" (new, survives nickname changes) or legacy "ref_<username>".
  const byTg = startParam?.match(/^r(\d+)$/);
  if (byTg && Number(byTg[1]) !== tg.id) {
    const { data } = await admin.from("players").select("id, tg_id, ui_lang, referrals_count, notify_enabled").eq("tg_id", Number(byTg[1])).maybeSingle();
    inviter = data;
  } else if (startParam?.startsWith("ref_")) {
    const refName = startParam.slice(4);
    const { data } = await admin.from("players").select("id, tg_id, ui_lang, referrals_count, notify_enabled").eq("username", refName).maybeSingle();
    inviter = data;
  }

  const { error } = await admin.from("players").insert({
    id: authId,
    tg_id: tg.id,
    username,
    photo_url: tg.photo_url ?? null,
    ui_lang: uiLang,
    native_lang: nativeLang,
    target_lang: targetLang,
    coins: inviter ? REF_NEW_PLAYER_BONUS : 0,
    referred_by: inviter?.id ?? null,
  });
  if (error) throw error;

  if (inviter) {
    await admin.rpc("internal_reward_referral", { p_inviter: inviter.id, p_amount: REF_INVITER_BONUS, p_new_player: authId });
    // Tell the inviter right away; a failure here must never block the new player's login.
    await notifyInviter(inviter, tg.first_name || tg.username || "").catch((e) => console.error("REF_NOTIFY_FAILED", String(e)));
  }
  return { id: authId, imported: false };
}

interface Inviter { id: string; tg_id: number | null; ui_lang: string; referrals_count: number; notify_enabled: boolean }

async function notifyInviter(inv: Inviter, friend: string) {
  if (!inv.tg_id || inv.notify_enabled === false) return;
  const n = inv.referrals_count + 1;
  const uk = inv.ui_lang === "uk";
  const who = friend ? (uk ? `${friend} прийшов` : `${friend} пришёл`) : (uk ? "Друг прийшов" : "Друг пришёл");
  const text = uk
    ? `🎉 Вітаємо! ${who} за твоїм посиланням.\n+${REF_INVITER_BONUS} TIME вже на балансі. Запрошено друзів: ${n}.`
    : `🎉 Поздравляем! ${who} по твоей ссылке.\n+${REF_INVITER_BONUS} TIME уже на балансе. Приглашено друзей: ${n}.`;
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: inv.tg_id, text, reply_markup: { inline_keyboard: [[{ text: uk ? "▶ Грати" : "▶ Играть", url: APP_URL }]] } }),
  });
  if (!res.ok) console.error("REF_NOTIFY_STATUS", res.status);
}

async function issueSession(tgId: number) {
  const { data: link, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: emailFor(tgId) });
  if (error || !link?.properties?.hashed_token) throw new Error(`generateLink: ${error?.message}`);

  const anon: SupabaseClient = createClient(SUPABASE_URL, ANON_KEY, { auth: { persistSession: false } });
  const { data, error: otpErr } = await anon.auth.verifyOtp({
    type: "magiclink",
    token_hash: link.properties.hashed_token,
  });
  if (otpErr || !data.session) throw new Error(`verifyOtp: ${otpErr?.message}`);
  const s = data.session;
  return { access_token: s.access_token, refresh_token: s.refresh_token, expires_at: s.expires_at };
}

async function linkLegacy(playerId: string, username: string, password: string) {
  const { data: player } = await admin.from("players").select("legacy_username, stats").eq("id", playerId).single();
  if (player?.legacy_username) return json({ error: "ALREADY_LINKED" }, 400);

  // At most 5 wrong passwords per hour per player.
  const stats = (player?.stats ?? {}) as Record<string, unknown>;
  const now = Date.now();
  const fails = ((stats.link_fails as number[] | undefined) ?? []).filter((t) => now - t < 3_600_000);
  if (fails.length >= 5) return json({ error: "TOO_MANY_TRIES" }, 429);

  const { data: legacy } = await admin.from("user_progress").select("*").eq("username", username).maybeSingle();
  const row = legacy as LegacyRow | null;
  // Same answer for "no such user" and "wrong password".
  if (!row || !row.password || row.password !== password) {
    await admin.from("players").update({ stats: { ...stats, link_fails: [...fails, now] } }).eq("id", playerId);
    return json({ error: "BAD_CREDENTIALS" }, 400);
  }
  if (row.tg_id) return json({ error: "HAS_TELEGRAM" }, 400);

  const { data: taken } = await admin.from("players").select("id").eq("legacy_username", row.username).maybeSingle();
  if (taken) return json({ error: "ALREADY_LINKED" }, 400);

  const { error } = await admin.from("players").update(legacyToPlayer(row)).eq("id", playerId);
  if (error) throw error;
  const progress = legacyToProgress(row).map((p) => ({ ...p, player_id: playerId }));
  if (progress.length) await admin.from("player_progress").upsert(progress);
  await admin.rpc("internal_import_legacy_promos", { p_player: playerId, p_legacy_username: row.username });
  return json({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);

  try {
    const body = await req.json();
    const valid = await validateInitData(String(body.initData ?? ""), BOT_TOKEN);
    if (!valid) {
      // Diagnostics without secrets: which bot the stored token belongs to, and which fields arrived.
      const keys = [...new URLSearchParams(String(body.initData ?? "")).keys()].join(",");
      const me = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getMe`).then((r) => r.json()).catch(() => null);
      console.error("BAD_INIT_DATA", { keys, tokenBot: me?.result?.username ?? `getMe failed: ${me?.description ?? "no response"}` });
      return json({ error: "BAD_INIT_DATA" }, 401);
    }

    const { data: existing } = await admin.from("players").select("id").eq("tg_id", valid.user.id).maybeSingle();
    let playerId = existing?.id as string | undefined;
    let isNew = false;
    let imported = false;
    if (!playerId) {
      if (!betaAllowed(valid.user.id, valid.startParam)) return json({ error: "BETA_CLOSED" }, 403);
      const created = await createPlayer(valid.user, valid.startParam);
      playerId = created.id;
      isNew = !created.imported;
      imported = created.imported;
    } else {
      await admin.from("players")
        .update({ last_seen_at: new Date().toISOString(), photo_url: valid.user.photo_url ?? null })
        .eq("id", playerId);
    }

    if (body.action === "link_legacy") {
      if (!IMPORT_LEGACY) return json({ error: "DISABLED" }, 400);
      return await linkLegacy(playerId, String(body.username ?? "").trim(), String(body.password ?? ""));
    }

    const session = await issueSession(valid.user.id);
    return json({ session, isNew, imported });
  } catch (e) {
    console.error("auth-telegram:", (e as Error).message);
    return json({ error: "SERVER" }, 500);
  }
});
