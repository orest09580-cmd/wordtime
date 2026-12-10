// tester-news: posts queued update notes (public.tester_news, unsent) to the testers' Telegram chat.
//
// POST /tester-news  -> { sent, queued }
// POST /tester-news?webhook=info  -> where the bot's updates go (diagnostics)
// POST /tester-news?webhook=setup -> send the bot's updates to telegram-pay
// Claude adds a row to tester_news after each release and calls this function. Anyone calling it can only
// make the bot post notes that are already queued, so it needs no key. The chat is set by /testers (telegram-pay).
//
// Secrets: TELEGRAM_BOT_TOKEN. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const APP_URL = Deno.env.get("BOT_APP_URL") ?? "https://t.me/WordTimes_bot/app";
// The «Список изменений» banner on top of every note (source: marketing/changelog/, served by the site).
const BANNER_URL = Deno.env.get("NEWS_BANNER_URL") ?? "https://tomix-dev.github.io/wordtime/news/changelog.jpg";
// Telegram allows 1024 characters of photo caption (tags not counted); a longer note goes as a text after the picture.
const CAPTION_MAX = 1024;
const visibleLength = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&(lt|gt|amp|quot);/g, "x").length;
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

/** Webhook secret: TELEGRAM_WEBHOOK_SECRET if set, otherwise derived from the bot token (same in tester-news). */
async function webhookSecret(): Promise<string> {
  const set = (Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "").trim();
  if (set) return set;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`wordtime-webhook:${BOT_TOKEN}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "METHOD" }, 405);
  try {
    // Diagnostics: where Telegram delivers the bot's updates (no token in the answer).
    if (new URL(req.url).searchParams.get("webhook") === "info") {
      const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/getWebhookInfo`).then((x) => x.json());
      const w = r.result ?? {};
      return json({
        host: w.url ? new URL(w.url).host + new URL(w.url).pathname : "",
        allowed_updates: w.allowed_updates ?? "default",
        pending: w.pending_update_count, last_error: w.last_error_message ?? null, last_error_at: w.last_error_date ?? null,
      });
    }
    // Points the bot's updates (messages, Stars pre-checkout) at telegram-pay. Always the same address, so it is
    // safe to repeat. The secret makes telegram-pay accept only Telegram's calls.
    if (new URL(req.url).searchParams.get("webhook") === "setup") {
      const secret = await webhookSecret();
      const r = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/setWebhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: `${Deno.env.get("SUPABASE_URL")}/functions/v1/telegram-pay`,
          allowed_updates: ["message", "pre_checkout_query"],
          secret_token: secret,
        }),
      }).then((x) => x.json());
      return json({ ok: r.ok, description: r.description });
    }
    const { data: chat } = await admin.from("bot_settings").select("value").eq("key", "testers_chat").maybeSingle();
    if (!chat?.value) return json({ error: "NO_CHAT" }, 400);

    const { data: news } = await admin.from("tester_news").select("id, text").is("sent_at", null).order("id").limit(10);
    let sent = 0;
    const tg = (method: string, body: Record<string, unknown>) =>
      fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: Number(chat.value), parse_mode: "HTML", ...body }),
      });
    const button = { inline_keyboard: [[{ text: "▶ Открыть игру", url: APP_URL }]] };
    for (const n of news ?? []) {
      // The note is written in Telegram HTML (<b>, <i>, <blockquote>), like a changelog (2026-12-10). The banner goes
      // on top with the note as its caption; if the note is too long, the banner first and then the note as a message.
      let res: Response;
      if (visibleLength(n.text) <= CAPTION_MAX) {
        res = await tg("sendPhoto", { photo: BANNER_URL, caption: n.text, reply_markup: button });
      } else {
        await tg("sendPhoto", { photo: BANNER_URL });
        res = await tg("sendMessage", { text: n.text, reply_markup: button, link_preview_options: { is_disabled: true } });
      }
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
