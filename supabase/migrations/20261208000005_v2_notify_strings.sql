-- Texts for the reminders switch (ru + uk).
insert into public.ui_strings (key, lang, text) values
  ('settings_notify_label', 'ru', 'Напоминания в Telegram'), ('settings_notify_label', 'uk', 'Нагадування в Telegram'),
  ('settings_notify_hint', 'ru', 'Раз в день вечером: серия, подарок дня, ферма'), ('settings_notify_hint', 'uk', 'Раз на день увечері: серія, подарунок дня, ферма'),
  ('notify_denied', 'ru', 'Разреши боту писать тебе, чтобы получать напоминания'), ('notify_denied', 'uk', 'Дозволь боту писати тобі, щоб отримувати нагадування')
on conflict (key, lang) do update set text = excluded.text;
