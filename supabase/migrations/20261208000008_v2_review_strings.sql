-- WordTime 2.0: texts for the review-mistakes mode and the new referral bonus (ru + uk).
insert into public.ui_strings (key, lang, text) values
  ('mode_review_title', 'ru', 'Работа над ошибками'), ('mode_review_title', 'uk', 'Робота над помилками'),
  ('mode_review_desc', 'ru', 'Повтори слова, в которых ошибся'), ('mode_review_desc', 'uk', 'Повтори слова, в яких помилився'),
  ('review_question', 'ru', 'Как переводится?'), ('review_question', 'uk', 'Як перекладається?'),
  ('review_left', 'ru', 'Осталось: {n}'), ('review_left', 'uk', 'Залишилось: {n}'),
  ('review_done', 'ru', 'Все ошибки исправлены!'), ('review_done', 'uk', 'Усі помилки виправлено!'),
  ('review_done_sub', 'ru', 'Ты исправил {n} слов и получил {exp} EXP.'), ('review_done_sub', 'uk', 'Ти виправив {n} слів і отримав {exp} EXP.'),
  ('review_empty', 'ru', 'Ошибок пока нет'), ('review_empty', 'uk', 'Помилок поки немає'),
  ('review_empty_sub', 'ru', 'Когда ошибёшься в любой игре, слово появится здесь, и его можно будет закрепить.'),
  ('review_empty_sub', 'uk', 'Коли помилишся в будь-якій грі, слово з''явиться тут, і його можна буде закріпити.'),
  ('settings_ref_hint', 'ru', 'Отправь ссылку другу и получи 300 TIME за его регистрацию!'),
  ('settings_ref_hint', 'uk', 'Надішли посилання другові та отримай 300 TIME за його реєстрацію!')
on conflict (key, lang) do update set text = excluded.text;
