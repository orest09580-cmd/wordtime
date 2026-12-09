// tester-news: posts queued update notes (public.tester_news, unsent) to the testers' Telegram chat.
//
// POST /tester-news  -> { sent, queued }
// Claude adds a row to tester_news after each release and calls this function. Anyone calling it can only
// make the bot post notes that are already queued, so it needs no key. The chat is set by /testers (telegram-pay).
//
// Secrets: TELEGRAM_BOT_TOKEN. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const APP_URL = Deno.env.get("BOT_APP_URL") ?? "https://t.me/WordTimes_bot/app";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  try {
    const { data: chat } = await admin.from("bot_settings").select("value").eq("key", "testers_chat").maybeSingle();
    if (!chat?.value) return json({ error: "NO_CHAT" }, 400);

    const { data: news } = await admin.from("tester_news").select("id, text").is("sent_at", null).order("id").limit(10);
    let sent = 0;
    for (const n of news ?? []) {
      const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: Number(chat.value),
          text: `🚀 Обновление WordTime\n\n${n.text}\n\nЗаходите, проверяйте и пишите сюда, если что-то не так 👇`,
          reply_markup: { inline_keyboard: [[{ text: "▶ Открыть игру", url: APP_URL }]] },
        }),
      });
      if (!res.ok) {
        console.error("TESTER_NEWS_SEND", res.status, (await res.json().catch(() => ({})))?.description);
        break; // keep the rest queued
      }
      await admin.from("tester_news").update({ sent_at: new Date().toISOString() }).eq("id", n.id);
      sent++;
    }
    return json({ sent, queued: (news?.length ?? 0) - sent });
  } catch (e) {
    console.error("tester-news:", (e as Error).message);
    return json({ error: "SERVER" }, 500);
  }
});
