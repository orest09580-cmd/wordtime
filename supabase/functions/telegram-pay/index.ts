// telegram-pay: Telegram Stars purchases.
//
// POST /telegram-pay/create-invoice  (Authorization: Bearer <player session>)  { packId }
//      -> { invoiceLink }
// POST /telegram-pay                 Telegram bot webhook (pre_checkout_query, successful_payment)
//
// Secrets: TELEGRAM_BOT_TOKEN; TELEGRAM_WEBHOOK_SECRET is optional (else derived from the token). The webhook is set
// by tester-news?webhook=setup with the same secret, so only Telegram's calls are accepted.

import { createClient } from "npm:@supabase/supabase-js@2";

const BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN")!;
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});

// Price in Stars and coins granted. The server is the only source of truth.
const PACKS: Record<string, { stars: number; coins: number }> = {
  starter: { stars: 99, coins: 8000 },
  pack_1: { stars: 50, coins: 2000 },
  pack_2: { stars: 150, coins: 6300 },
  pack_3: { stars: 199, coins: 11000 },
  pack_4: { stars: 399, coins: 24000 },
  pack_5: { stars: 999, coins: 65000 },
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json" } });

const tg = (method: string, payload: unknown) =>
  fetch(`https://api.telegram.org/bot${BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

/** Webhook secret: TELEGRAM_WEBHOOK_SECRET if set, otherwise derived from the bot token (same in tester-news). */
async function webhookSecret(): Promise<string> {
  const set = (Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "").trim();
  if (set) return set;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`wordtime-webhook:${BOT_TOKEN}`));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function createInvoice(req: Request, body: { packId?: string; username?: string }) {
  const pack = body.packId ? PACKS[body.packId] : undefined;
  if (!pack) return json({ error: "BAD_PACK" }, 400);

  let payer: string | null = null;
  const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
  if (token) {
    const { data } = await admin.auth.getUser(token);
    if (data.user) payer = data.user.id;
  }
  if (payer) {
    if (body.packId === "starter") {
      const { data: p } = await admin.from("players").select("starter_bought").eq("id", payer).single();
      if (p?.starter_bought) return json({ error: "ALREADY_BOUGHT" }, 400);
    }
  } else if (body.username) {
    payer = `legacy:${body.username}`; // old site, until the switch-over
  } else {
    return json({ error: "NOT_AUTHENTICATED" }, 401);
  }

  const res = await tg("createInvoiceLink", {
    title: "WordTime Premium",
    description: `Пакет: ${body.packId}`,
    payload: JSON.stringify({ p: body.packId, u: payer }),
    provider_token: "",
    currency: "XTR",
    prices: [{ label: "Stars", amount: pack.stars }],
  });
  const data = await res.json();
  if (!data.ok) return json({ error: "TELEGRAM" }, 502);
  return json({ invoiceLink: data.result });
}

async function grant(sp: { invoice_payload: string; currency: string; total_amount: number; telegram_payment_charge_id: string }) {
  const payload = JSON.parse(sp.invoice_payload) as { p: string; u: string };
  const pack = PACKS[payload.p];
  if (!pack || sp.currency !== "XTR" || sp.total_amount !== pack.stars) {
    console.error("payment amount mismatch", payload.p, sp.total_amount);
    return;
  }

  if (UUID.test(payload.u)) {
    const { error } = await admin.rpc("internal_grant_payment", {
      p_charge_id: sp.telegram_payment_charge_id,
      p_player: payload.u,
      p_pack: payload.p,
      p_stars: sp.total_amount,
    });
    if (error) console.error("grant:", error.message);
    return;
  }

  // Legacy site (payload.u = "legacy:<username>" or a bare username from the old client).
  const username = payload.u.replace(/^legacy:/, "");
  const { error: dup } = await admin.from("payments").insert({
    telegram_charge_id: sp.telegram_payment_charge_id, player_id: null, pack: payload.p, stars: sp.total_amount, coins: pack.coins,
  });
  if (dup) return; // already processed
  const { data: user } = await admin.from("user_progress").select("coins").eq("username", username).single();
  await admin.from("user_progress").update({ coins: (user?.coins || 0) + pack.coins }).eq("username", username);
}

// Testers' chat for update news (see the tester-news function). The developer adds the bot to the group and sends
// /testers there: the bot remembers the chat. If Telegram upgrades the group to a supergroup, the new id is kept.
const OWNER_TG = 603628462;
interface TgMessage {
  text?: string; from?: { id: number }; chat: { id: number; type: string }; migrate_to_chat_id?: number;
}
async function testersChat(m: TgMessage) {
  if (m.migrate_to_chat_id) {
    await admin.from("bot_settings").update({ value: String(m.migrate_to_chat_id), updated_at: new Date().toISOString() })
      .eq("key", "testers_chat").eq("value", String(m.chat.id));
    return;
  }
  if (!/^\/testers(@\w+)?$/.test(m.text?.trim() ?? "")) return;
  console.log("TESTERS_CMD", { from: m.from?.id === OWNER_TG ? "owner" : "other", type: m.chat.type });
  if (m.from?.id !== OWNER_TG || !["group", "supergroup"].includes(m.chat.type)) return;
  const { error } = await admin.from("bot_settings")
    .upsert({ key: "testers_chat", value: String(m.chat.id), updated_at: new Date().toISOString() });
  await tg("sendMessage", {
    chat_id: m.chat.id,
    text: error
      ? "⚠️ Не получилось подключить чат. Попробуй ещё раз позже."
      : "✅ Чат тестеров подключён! Сюда будут приходить новости о каждом обновлении WordTime.",
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  try {
    const url = new URL(req.url);
    const body = await req.json();

    if (url.pathname.endsWith("/create-invoice")) return await createInvoice(req, body);

    // Telegram webhook.
    if (req.headers.get("X-Telegram-Bot-Api-Secret-Token") !== await webhookSecret()) {
      return new Response("Forbidden", { status: 403 });
    }

    if (body.pre_checkout_query) {
      const q = body.pre_checkout_query;
      let ok = false;
      try {
        const payload = JSON.parse(q.invoice_payload);
        const pack = PACKS[payload.p];
        ok = !!pack && q.currency === "XTR" && q.total_amount === pack.stars;
      } catch { ok = false; }
      await tg("answerPreCheckoutQuery", ok
        ? { pre_checkout_query_id: q.id, ok: true }
        : { pre_checkout_query_id: q.id, ok: false, error_message: "Invalid order" });
      return new Response("OK");
    }

    if (body.message?.successful_payment) await grant(body.message.successful_payment);
    if (body.message) await testersChat(body.message);
    return new Response("OK");
  } catch (e) {
    console.error("telegram-pay:", (e as Error).message);
    return new Response("OK");
  }
});
