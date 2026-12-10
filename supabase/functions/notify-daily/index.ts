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

type Kind = "streak" | "gift" | "story" | "midstory" | "comeback";
interface Candidate { player_id: string; tg_id: number; lang: "ru" | "uk"; kind: Kind; streak: number; name: string }
// Every reminder is a message from Baba Zina to her grandson (or granddaughter) abroad.
const TEXTS: Record<"ru" | "uk", Record<Kind, string[]> & { button: string }> = {
  ru: {
    streak: [
      "👵 {name}, внучок, ты уже {n} дн. подряд учишь английский! Не бросай сегодня, а то серия сгорит в полночь.",
      "👵 Баба Зина волнуется: серия {n} дн. под угрозой. Один урок, и я спокойна.",
    ],
    gift: [
      "🥧 {name}, я тебе гостинец передала! Забери, пока не остыл.",
      "🥧 Баба Зина собрала тебе гостинец на сегодня. Загляни, внучок!",
    ],
    story: [
      "👵 {name}, ну что там, в Лондорфе? Рассказывай, что дальше было!",
      "📞 Баба Зина звонит: «Ты где пропал? Новый эпизод ждёт!»",
    ],
    // Dropped the story half-way (2026-12-10).
    midstory: [
      "👵 {name}, ты куда пропал посреди всего?! Я же волнуюсь. Галя уже спрашивает, как там у тебя дела…",
      "📞 Баба Зина: «Внучек, ты трубку бросил на самом интересном! Ну и что там дальше было?»",
      "👵 {name}, я пирожки напекла, а ты молчишь. Расскажи бабушке, чем всё закончилось!",
    ],
    comeback: [
      "👵 {name}, ты чего не пишешь? Баба Зина переживает. Хоть пару слов выучи!",
      "📚 Внучок, пять минут английского в день, и никто тебя в Лондорфе не обманет.",
    ],
    button: "▶ Открыть",
  },
  uk: {
    streak: [
      "👵 {name}, онучку, ти вже {n} дн. поспіль вчиш англійську! Не кидай сьогодні, бо серія згорить опівночі.",
      "👵 Баба Зіна хвилюється: серія {n} дн. під загрозою. Один урок, і я спокійна.",
    ],
    gift: [
      "🥧 {name}, я тобі гостинець передала! Забери, поки не вистиг.",
      "🥧 Баба Зіна зібрала тобі гостинець на сьогодні. Зазирни, онучку!",
    ],
    story: [
      "👵 {name}, ну що там, у Лондорфі? Розповідай, що було далі!",
      "📞 Баба Зіна дзвонить: «Ти де пропав? Новий епізод чекає!»",
    ],
    midstory: [
      "👵 {name}, ти куди зник посеред усього?! Я ж хвилююся. Галя вже питає, як там у тебе справи…",
      "📞 Баба Зіна: «Онучку, ти кинув слухавку на найцікавішому! Ну і що там далі було?»",
      "👵 {name}, я пиріжків напекла, а ти мовчиш. Розкажи бабусі, чим усе закінчилося!",
    ],
    comeback: [
      "👵 {name}, ти чого не пишеш? Баба Зіна переживає. Хоч пару слів вивчи!",
      "📚 Онучку, п'ять хвилин англійської на день, і ніхто тебе в Лондорфі не обдурить.",
    ],
    button: "▶ Відкрити",
  },
};

function render(c: Candidate) {
  const set = TEXTS[c.lang] ?? TEXTS.ru;
  const variants = set[c.kind] ?? set.comeback;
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
