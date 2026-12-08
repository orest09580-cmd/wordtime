-- Ключи 🔑 и игры по главам: тексты интерфейса.
-- Игры открываются по одной на главу (Найди пару → Правда или ложь → Speed Rush → Башня → Ниндзя → Эхо → Работа над ошибками).
-- Каждый урок в играх даёт 🔑 ключ; эпизоды истории стоят ключи и силу.
insert into public.ui_strings (key, lang, text) values
  ('mode_from_ch', 'ru', 'Откроется в главе {n}'), ('mode_from_ch', 'uk', 'Відкриється в розділі {n}'),
  ('mode_start_hint', 'ru', 'Играй и учись: за каждый урок 🔑 ключ, ⏳ TIME и 💪 сила'),
  ('mode_start_hint', 'uk', 'Грай і вчися: за кожен урок 🔑 ключ, ⏳ TIME і 💪 сила'),
  ('story_key_gain', 'ru', '+{k} 🔑 и +{n}% силы для истории'), ('story_key_gain', 'uk', '+{k} 🔑 і +{n}% сили для історії')
on conflict (key, lang) do update set text = excluded.text;
