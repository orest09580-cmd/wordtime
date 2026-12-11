// broadcast: sends one message from public.broadcasts to players' private chats with the bot.
//
// POST /broadcast?id=N&mode=dry   -> how many would get it, nothing sent
// POST /broadcast?id=N&mode=test  -> only to Orest (to see how it looks)
// POST /broadcast?id=N&mode=all   -> to every player with the bot and notifications on; once per message
// Needs header `x-notify-secret` (Vault secret notify_secret, checked by the database), so call it from SQL:
//   select net.http_post(url := '…/functions/v1/broadcast?id=1&mode=test',
//     headers := jsonb_build_object('x-notify-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_secret')));
// Secrets: TELEGRAM_BOT_TOKEN. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = (Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").trim();
const APP_URL = Deno.env.get("BOT_APP_URL") ?? "https://t.me/WordTimes_bot/app";
const OWNER_TG = 603628462;
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const json = (data: unknown, status = 200) => Response.json(data, { status });

interface Msg { id: number; text_ru: string; text_uk: string; photo_url: string | null; button_ru: string; button_uk: string; sent_at: string | null }
interface Player { id: string; tg_id: number; ui_lang: string | null }

async function send(m: Msg, p: Player): Promise<"sent" | "blocked" | "error"> {
  const uk = p.ui_lang === "uk";
  const text = uk ? m.text_uk : m.text_ru;
  const reply_markup = { inline_keyboard: [[{ text: uk ? m.button_uk : m.button_ru, url: APP_URL }]] };
  const [method, body] = m.photo_url
    ? ["sendPhoto", { chat_id: p.tg_id, photo: m.photo_url, caption: text, parse_mode: "HTML", reply_markup }]
    : ["sendMessage", { chat_id: p.tg_id, text, parse_mode: "HTML", reply_markup }];
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (res.ok) return "sent";
    const b = await res.json().catch(() => ({}));
    if (res.status === 429) { await sleep(((b?.parameters?.retry_after ?? 1) + 0.5) * 1000); continue; }
    if (res.status === 403 || (res.status === 400 && /chat not found/i.test(b?.description ?? ""))) return "blocked";
    console.error("BROADCAST_SEND", res.status, b?.description);
    return "error";
  }
  return "error";
}

Deno.serve(async (req) => {
  const given = req.headers.get("x-notify-secret") ?? "";
  const { data: ok } = given ? await admin.rpc("internal_check_notify_secret", { p_secret: given }) : { data: false };
  if (ok !== true) return new Response("forbidden", { status: 403 });
  const url = new URL(req.url);
  const id = Number(url.searchParams.get("id"));
  const mode = url.searchParams.get("mode") ?? "dry";

  const { data: m } = await admin.from("broadcasts").select("*").eq("id", id).maybeSingle<Msg>();
  if (!m) return json({ error: "NO_MESSAGE" }, 404);

  let q = admin.from("players").select("id, tg_id, ui_lang").not("tg_id", "is", null);
  q = mode === "test" ? q.eq("tg_id", OWNER_TG) : q.eq("notify_enabled", true).eq("bot_blocked", false);
  const { data: list, error } = await q.returns<Player[]>();
  if (error) return json({ error: "DB" }, 500);
  if (mode === "dry") return json({ would_send: list?.length ?? 0 });
  if (mode === "all" && m.sent_at) return json({ error: "ALREADY_SENT", sent_at: m.sent_at }, 409);
  if (mode !== "all" && mode !== "test") return json({ error: "MODE" }, 400);

  let sent = 0, failed = 0;
  const blocked: string[] = [];
  for (const p of list ?? []) {
    const r = await send(m, p);
    if (r === "sent") sent++; else if (r === "blocked") blocked.push(p.id); else failed++;
    await sleep(40); // well under Telegram's ~30 messages a second
  }
  if (mode === "all") {
    if (blocked.length) await admin.from("players").update({ bot_blocked: true }).in("id", blocked);
    await admin.from("broadcasts").update({ sent_at: new Date().toISOString(), sent, blocked: blocked.length }).eq("id", m.id);
  }
  console.log("BROADCAST_DONE", { id: m.id, mode, sent, blocked: blocked.length, failed });
  return json({ mode, sent, blocked: blocked.length, failed });
});
