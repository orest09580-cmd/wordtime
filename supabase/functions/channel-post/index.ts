// channel-post: publishes due posts from public.channel_posts to the Telegram channel.
//
// POST /channel-post            -> posts everything due now (called by pg_cron every 5 min, only when something is due)
// POST /channel-post?test=ID    -> sends post ID only to Orest's private chat, to see how it looks (queue untouched)
// Needs header `x-notify-secret` (Vault secret notify_secret). Channel: public.bot_settings key 'channel'.
// The bot must be an admin of the channel with the right to post.

import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = (Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").trim();
const OWNER_TG = 603628462;
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
const json = (data: unknown, status = 200) => Response.json(data, { status });

interface Poll { question: string; options: string[]; correct?: number; explanation?: string }
interface Post { id: number; title: string; photo_url: string | null; caption: string; poll: Poll | null; attempts: number }

async function tg(method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const b = await res.json().catch(() => ({}));
  if (!res.ok || !b.ok) throw new Error(`${method} ${res.status} ${b?.description ?? ""}`.trim());
  return b.result;
}

async function publish(chat: string | number, p: Post): Promise<number | null> {
  let first: number | null = null;
  if (p.photo_url) {
    const m = await tg("sendPhoto", { chat_id: chat, photo: p.photo_url, caption: p.caption, parse_mode: "HTML" });
    first = m.message_id;
  } else if (p.caption) {
    const m = await tg("sendMessage", { chat_id: chat, text: p.caption, parse_mode: "HTML", link_preview_options: { is_disabled: true } });
    first = m.message_id;
  }
  if (p.poll) {
    const quiz = typeof p.poll.correct === "number";
    const m = await tg("sendPoll", {
      chat_id: chat, question: p.poll.question, options: p.poll.options.map((text) => ({ text })),
      is_anonymous: true, ...(quiz ? { type: "quiz", correct_option_id: p.poll.correct, explanation: p.poll.explanation } : {}),
    });
    first ??= m.message_id;
  }
  return first;
}

Deno.serve(async (req) => {
  const given = req.headers.get("x-notify-secret") ?? "";
  const { data: ok } = given ? await admin.rpc("internal_check_notify_secret", { p_secret: given }) : { data: false };
  if (ok !== true) return new Response("forbidden", { status: 403 });
  const url = new URL(req.url);

  const testId = url.searchParams.get("test");
  if (testId) {
    const { data: p } = await admin.from("channel_posts").select("*").eq("id", Number(testId)).maybeSingle<Post>();
    if (!p) return json({ error: "NO_POST" }, 404);
    try { await publish(OWNER_TG, p); return json({ test: p.id, ok: true }); }
    catch (e) { return json({ test: p.id, error: String(e) }, 502); }
  }

  const { data: setting } = await admin.from("bot_settings").select("value").eq("key", "channel").maybeSingle();
  const chat = setting?.value?.trim();
  if (!chat) return json({ error: "NO_CHANNEL" }, 400);

  const { data: due } = await admin.from("channel_posts").select("*")
    .is("sent_at", null).lt("attempts", 3).lte("post_at", new Date().toISOString()).order("post_at").limit(5)
    .returns<Post[]>();
  const done: unknown[] = [];
  for (const p of due ?? []) {
    // Claim the row first so two runs never post it twice.
    const { data: claimed } = await admin.from("channel_posts")
      .update({ sent_at: new Date().toISOString(), attempts: p.attempts + 1 }).eq("id", p.id).is("sent_at", null).select("id");
    if (!claimed?.length) continue;
    try {
      const message_id = await publish(/^-?\d+$/.test(chat) ? Number(chat) : chat, p);
      await admin.from("channel_posts").update({ message_id, error: null }).eq("id", p.id);
      done.push({ id: p.id, ok: true });
    } catch (e) {
      await admin.from("channel_posts").update({ sent_at: null, error: String(e).slice(0, 300) }).eq("id", p.id);
      console.error("CHANNEL_POST", p.id, String(e));
      done.push({ id: p.id, error: String(e) });
    }
  }
  return json({ posted: done });
});
