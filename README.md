# WordTime

Telegram Mini App for learning English and Norwegian (Bokmål) through short games.
React 19 + TypeScript + Vite on the front, Supabase (Postgres, RLS, Edge Functions) on the back,
hosted on GitHub Pages.

## How it fits together

- **Login** happens only through Telegram. The app sends Telegram's signed `initData` to the
  `auth-telegram` Edge Function, which checks the signature with the bot token and returns a
  Supabase session. Old players are moved over automatically on their first login (matched by
  Telegram id); players who used a login/password can link that account once in Settings.
- **All game logic runs in Postgres functions** (`supabase/migrations/*_v2_game_logic.sql`).
  The browser can read its own player row, but every change (coins, exp, levels, rewards)
  goes through an RPC that validates it. Direct writes to tables are blocked by RLS and grants.
- **Words** live in `units → lessons → items → item_texts` (one text per language).
  `lesson_words(from, to)` returns them in the player's target and native languages.
- **Payments** go through `telegram-pay`: the price list is on the server, the webhook checks
  the amount and credits the purchase once per Telegram charge id.

## Local development

```bash
cp .env.example .env    # fill in the Supabase URL and publishable key
npm install
npm run dev
```

Outside Telegram the app shows an "open in Telegram" screen, because there is no signed
`initData` to log in with.

## Deploy

Push to `main`; `.github/workflows/deploy.yml` builds and publishes to GitHub Pages.
In the repository settings:

1. **Pages → Source:** GitHub Actions.
2. Nothing else is required: the workflow already has the project's public Supabase URL,
   publishable key and bot link as defaults. To point the build elsewhere, set repository
   Variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_BOT_APP_URL`.
3. In BotFather (`/mybots` → bot → Bot Settings → Configure Mini App), set the Mini App URL to
   the Pages address, e.g. `https://<user>.github.io/<repo>/`.

No secret ever goes into this repository. The bot token, webhook secret and service-role key live
only in Supabase → Edge Functions → Secrets.

## Database

```
supabase/migrations/
  20261207000001_v2_schema.sql            tables, RLS, grants
  20261207000002_v2_game_logic.sql        RPCs (game rules, economy, Word Pass, events)
  20261207000003_v2_copy_legacy_data.sql  copies interface texts and promo codes from v1 tables
  20261207000004_v2_private_search_path.sql  pins search_path on internal helpers
  20261207000005_v2_ui_strings.sql        ru/uk texts for the new screens
  20261207000006_v2_ui_strings_2.sql      ru/uk errors, rewards, shop and event texts
supabase/seed/vocab_core.sql              course content: 33 units, 150 levels, 750 words/phrases (en, nb; ru, uk)
supabase/functions/
  auth-telegram/   Telegram login, legacy account import/linking, referrals
  telegram-pay/    Stars invoices and the payment webhook
supabase/tests/    local SQL tests (run against a plain Postgres with tests/00_supabase_stub.sql)
```

The v1 tables (`user_progress`, `words`, `interface_text`, …) are left untouched, so the old site
keeps working until the switch.

All migrations, the vocabulary seed and both Edge Functions are already applied to the
production project; the files are here so the setup can be reproduced.
