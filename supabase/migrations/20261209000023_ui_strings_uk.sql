-- Missing Ukrainian interface texts (Orest, 2026-12-09: «выбрал украинский, а где-то осталось по-русски»).
-- Found by comparing every t('key') in the code with public.ui_strings: the «Уроки» screen header and the sound,
-- vibration and voice settings had no rows, so the Russian text from the code was shown.
-- To fix a text later: Supabase → Table Editor → ui_strings, find the key, edit «text» for lang uk (or ru).
begin;
insert into public.ui_strings (key, lang, text) values
  ('lsn_hero_title', 'ru', 'Учись и зарабатывай'),
  ('lsn_hero_title', 'uk', 'Вчись і заробляй'),
  ('lsn_hero_desc', 'ru', 'Каждый пройденный урок даёт награды для истории'),
  ('lsn_hero_desc', 'uk', 'Кожен пройдений урок дає нагороди для історії'),
  ('lsn_new', 'ru', 'новая'),
  ('lsn_new', 'uk', 'нова'),
  ('lsn_open_count', 'ru', 'Открыто игр: {n} из {m}'),
  ('lsn_open_count', 'uk', 'Відкрито ігор: {n} з {m}'),
  ('settings_sfx_label', 'ru', 'Звуки'),
  ('settings_sfx_label', 'uk', 'Звуки'),
  ('settings_sfx_hint', 'ru', 'Щелчки в эпизодах истории, огонёк и подарки'),
  ('settings_sfx_hint', 'uk', 'Клацання в епізодах історії, вогник і подарунки'),
  ('settings_vibro_label', 'ru', 'Вибрация'),
  ('settings_vibro_label', 'uk', 'Вібрація'),
  ('settings_vibro_hint', 'ru', 'Лёгкий отклик на нажатия и ответы'),
  ('settings_vibro_hint', 'uk', 'Легкий відгук на натискання й відповіді'),
  ('settings_voice_label', 'ru', 'Голос телефона для слов'),
  ('settings_voice_label', 'uk', 'Голос телефону для слів'),
  ('settings_voice_hint', 'ru', 'В историях звучит наш записанный голос. Этот — для слов в мини-играх. ⭐ — лучший на твоём телефоне.'),
  ('settings_voice_hint', 'uk', 'В історіях звучить наш записаний голос. Цей — для слів у міні-іграх. ⭐ — найкращий на твоєму телефоні.'),
  ('btn_back', 'ru', 'Назад'),
  ('btn_back', 'uk', 'Назад')
on conflict (key, lang) do update set text = excluded.text;
commit;
