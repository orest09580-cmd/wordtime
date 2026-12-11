// channel-quest: the special quest «Вступи в канал бабы Зины» (Orest, 2026-12-11).
//
// POST /channel-quest   (Authorization: Bearer <player session>)
//   -> asks Telegram whether the player is in the channel (getChatMember; the bot is an admin of it),
//      and if so pays the reward once via public.internal_channel_reward: 200 TIME, an ordinary parcel, 5 energy drinks.
//   <- { player, coins, case, drinks }  or  { error: 'NOT_MEMBER' | 'ALREADY_CLAIMED' | 'NOT_AUTHENTICATED' | 'SERVER' }
// Channel: public.bot_settings key 'channel' (@name or numeric id). Secrets: TELEGRAM_BOT_TOKEN.

import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = (Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").trim();
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

const MEMBER = new Set(["creator", "administrator", "member"]);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);

  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return json({ error: "NOT_AUTHENTICATED" }, 401);
  const { data: auth } = await admin.auth.getUser(token);
  const uid = auth?.user?.id;
  if (!uid) return json({ error: "NOT_AUTHENTICATED" }, 401);

  const { data: p } = await admin.from("players").select("tg_id, claimed_quests").eq("id", uid).maybeSingle();
  if (!p?.tg_id) return json({ error: "NOT_AUTHENTICATED" }, 401);
  if (Number(p.claimed_quests?.channel ?? 0) > 0) return json({ error: "ALREADY_CLAIMED" });

  const { data: setting } = await admin.from("bot_settings").select("value").eq("key", "channel").maybeSingle();
  const chat = String(setting?.value ?? "").trim();
  if (!chat || !BOT_TOKEN) return json({ error: "SERVER" }, 500);

  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getChatMember`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chat, user_id: p.tg_id }),
  });
  const tg = await res.json().catch(() => null);
  if (!tg?.ok) {
    // Telegram says «user not found» for someone who never joined.
    if (res.status === 400) return json({ error: "NOT_MEMBER" });
    console.error("getChatMember failed", res.status, tg?.description);
    return json({ error: "SERVER" }, 502);
  }
  const m = tg.result;
  const inside = MEMBER.has(m?.status) || (m?.status === "restricted" && m?.is_member === true);
  if (!inside) return json({ error: "NOT_MEMBER" });

  const { data, error } = await admin.rpc("internal_channel_reward", { p_player: uid });
  if (error) {
    const code = /ALREADY_CLAIMED/.test(error.message) ? "ALREADY_CLAIMED" : "SERVER";
    if (code === "SERVER") console.error("internal_channel_reward", error.message);
    return json({ error: code }, code === "SERVER" ? 500 : 200);
  }
  return json(data);
});
