// notify-daily: sends each eligible player at most one reminder a day in Telegram.
//
// Called by pg_cron every evening: POST with header `x-notify-secret` (the Vault secret `notify_secret`).
// `?dry=1` returns who would get which message without sending anything.
//
// The shared secret lives only in Supabase Vault (name: notify_secret); the database checks it.
// Secrets: TELEGRAM_BOT_TOKEN. SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.

import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = (Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "").trim();
const APP_URL = Deno.env.get("BOT_APP_URL") ?? "https://t.me/WordTimes_bot/app";
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

type Kind = "streak" | "gift" | "farm" | "comeback";
interface Candidate { player_id: string; tg_id: number; lang: "ru" | "uk"; kind: Kind; streak: number; name: string }

const TEXTS: Record<"ru" | "uk", Record<Kind, string[]> & { button: string }> = {
  ru: {
    streak: [
      "🔥 {name}, твоя серия {n} дн. сгорит в полночь! Один раунд, и она в безопасности.",
      "⏰ Тикки волнуется: серия {n} дн. под угрозой. Заглянешь на пару минут?",
    ],
    gift: [
      "🎁 {name}, сегодняшний подарок в календаре ещё не забран. Он ждёт тебя!",
      "🎁 Ежедневная награда готова. Забери её и сыграй раунд, пока она не пропала.",
    ],
    farm: [
      "⚡ Ферма намайнила искры, пока тебя не было. Самое время их собрать!",
    ],
    comeback: [
      "👋 {name}, Тикки скучает! Пять минут в день, и новые слова запомнятся сами.",
      "📚 Пара новых слов сегодня? Один быстрый раунд, и ты на шаг ближе к новому уровню.",
    ],
    button: "▶ Играть",
  },
  uk: {
    streak: [
      "🔥 {name}, твоя серія {n} дн. згорить опівночі! Один раунд, і вона в безпеці.",
      "⏰ Тіккі хвилюється: серія {n} дн. під загрозою. Зазирнеш на пару хвилин?",
    ],
    gift: [
      "🎁 {name}, сьогоднішній подарунок у календарі ще не забраний. Він чекає на тебе!",
      "🎁 Щоденна нагорода готова. Забери її та зіграй раунд, поки вона не зникла.",
    ],
    farm: [
      "⚡ Ферма намайнила іскри, поки тебе не було. Саме час їх зібрати!",
    ],
    comeback: [
      "👋 {name}, Тіккі сумує! П'ять хвилин на день, і нові слова запам'ятаються самі.",
      "📚 Пара нових слів сьогодні? Один швидкий раунд, і ти на крок ближче до нового рівня.",
    ],
    button: "▶ Грати",
  },
};

function render(c: Candidate) {
  const set = TEXTS[c.lang] ?? TEXTS.ru;
  const variants = set[c.kind];
  const text = variants[Math.floor(Math.random() * variants.length)]
    .replaceAll("{name}", c.name)
    .replaceAll("{n}", String(c.streak));
  return { text, button: set.button };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function send(c: Candidate): Promise<"sent" | "blocked" | "error"> {
  const { text, button } = render(c);
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: c.tg_id,
        text,
        reply_markup: { inline_keyboard: [[{ text: button, url: APP_URL }]] },
      }),
    });
    if (res.ok) return "sent";
    const body = await res.json().catch(() => ({}));
    if (res.status === 429) { await sleep(((body?.parameters?.retry_after ?? 1) + 0.5) * 1000); continue; }
    // 403: blocked the bot or never started it; 400 "chat not found" means the same for us.
    if (res.status === 403 || (res.status === 400 && /chat not found/i.test(body?.description ?? ""))) return "blocked";
    console.error("SEND_FAILED", { status: res.status, description: body?.description });
    return "error";
  }
  return "error";
}

Deno.serve(async (req) => {
  const given = req.headers.get("x-notify-secret") ?? "";
  const { data: ok } = given ? await admin.rpc("internal_check_notify_secret", { p_secret: given }) : { data: false };
  if (ok !== true) return new Response("forbidden", { status: 403 });
  const dry = new URL(req.url).searchParams.get("dry") === "1";

  const { data, error } = await admin.rpc("internal_notify_candidates", { p_limit: 1000 });
  if (error) { console.error("CANDIDATES_FAILED", error.message); return new Response("db error", { status: 500 }); }
  const list = (data ?? []) as Candidate[];

  if (dry) {
    return Response.json(list.map((c) => ({ kind: c.kind, lang: c.lang, text: render(c).text })));
  }

  const sent: string[] = [];
  const blocked: string[] = [];
  let failed = 0;
  for (const c of list) {
    const r = await send(c);
    if (r === "sent") sent.push(c.player_id);
    else if (r === "blocked") blocked.push(c.player_id);
    else failed++;
    await sleep(40); // stay well under Telegram's ~30 messages per second
  }
  const { error: markErr } = await admin.rpc("internal_mark_notified", { p_sent: sent, p_blocked: blocked });
  if (markErr) console.error("MARK_FAILED", markErr.message);
  console.log("NOTIFY_DONE", { candidates: list.length, sent: sent.length, blocked: blocked.length, failed });
  return Response.json({ candidates: list.length, sent: sent.length, blocked: blocked.length, failed });
});
