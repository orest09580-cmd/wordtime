import { toast } from '../lib/toast';
import { rpc } from '../lib/supabase';
import { voiceOf, voiceOfFace } from './voices';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useAction } from '../lib/game';
import { Page } from '../components/Page';
import { IconBack, IconLock } from '../components/Icons';
import { Ico } from '../components/Ico';
import { useI18n } from '../lib/i18n';
import { haptic, tg } from '../lib/telegram';
import { feedback, relayClick } from '../lib/sfx';
import { CLIENT_MS, levelOf, makeOrder, payBonus, type Order } from './rush';

/** Orest's Telegram ID: only he sees the developer test button. */
const OWNER_TG = 603628462;
import { speak } from '../lib/tts';
import { shuffle } from '../games/common';
import { GameIcon, chapterGame, useStartMode } from '../pages/Mode';
import { ALL_EPISODES, CHAPTERS, JOB_WORDS, NEXT_TEASER, allDone, chapterOfEpisode, currentChapter } from './content';
import {
  DRINK_POWER, LESSON_DRINKS, POWER_CAP, POWER_PRICE, boosted, TICKET_PRICE, UPGRADES, clientPay, livePower, mealFood, stallEarned, stallRate, story,
  storyError, upgradePrice, useStory, waitFor,
  type StoryState,
} from './state';
import type { Effects, Episode, L, Step, Who } from './types';
import { NEXT_MORNING, PROLOGUE, PROLOGUE_ID } from './prologue';
import { Exam } from './Exam';
import { Expiry } from './Expiry';

const IMG = `${import.meta.env.BASE_URL}story/`;
const KEBAB = 5;
const HOSTEL = 8;

/* ── language ─────────────────────────────────────────────── */

function useTx() {
  const { lang } = useI18n();
  const l: keyof L = lang === 'uk' ? 'uk' : 'ru';
  const s = useStory();
  const name = s.name || (l === 'uk' ? 'Онучок' : 'Внучок');
  return (x: L | string, vars?: Record<string, string | number>) => {
    let out = typeof x === 'string' ? x : x[l];
    out = out.replaceAll('{name}', name);
    if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v));
    return out;
  };
}

const r = (ru: string, uk: string): L => ({ ru, uk });
const UI = {
  netErr: r('Нет связи с сервером. Попробуй ещё раз', 'Немає звʼязку з сервером. Спробуй ще раз'),
  epErr: r('Этот эпизод пока закрыт', 'Цей епізод поки закритий'),
  title: r('Ба, я доехал!', 'Ба, я доїхав!'),
  chapter: r('Глава {n}', 'Розділ {n}'),
  goal: r('Цель главы', 'Мета розділу'),
  goalDone: r('Цель выполнена!', 'Мету виконано!'),
  bank: r('Копилка на билет в Лондорф', 'Скарбничка на квиток до Лондорфа'),
  toBank: r('Отложить 10 £', 'Відкласти 10 £'),
  sus: r('Подозрения бабушки', 'Підозри бабусі'),
  susLabel: r('Бабушка подозревает', 'Бабуся підозрює'),
  money: r('Деньги', 'Гроші'),
  health: r('Здоровье', 'Здоров’я'),
  food: r('Сытость', 'Ситість'),
  energy: r('Энергия', 'Енергія'),
  play: r('Играть', 'Грати'),
  replay: r('Ещё раз', 'Ще раз'),
  episodes: r('Эпизоды', 'Епізоди'),
  needMoney: r('Нужно {n} £', 'Потрібно {n} £'),
  noEnergy: r('Мало энергии. +1 через {t}', 'Замало енергії. +1 через {t}'),
  sideJobs: r('Подработка и жизнь', 'Підробіток і життя'),
  job: r('Час пик у Эша', 'Година пік у Еша'),
  jobDesc: r('Понимай заказы и зарабатывай. До {n} £ за смену', 'Розумій замовлення й заробляй. До {n} £ за зміну'),
  jobClosed: r('CLOSED — Health inspection. Ларёк закрыт санэпидемстанцией', 'CLOSED — Health inspection. Кіоск закрила санепідемстанція'),
  expiry: r('Срок годности', 'Термін придатності'),
  expiryDesc: r('Разбирай холодильник по этикеткам. До 25 £ за смену', 'Розбирай холодильник за етикетками. До 25 £ за зміну'),
  expiryHard: r('Последняя уборка перед проверкой. До 25 £', 'Останнє прибирання перед перевіркою. До 25 £'),
  eat: r('Кебаб у Эша', 'Кебаб у Еша'),
  eatDesc: r('+{n} сытости', '+{n} ситості'),
  hostel: r('Ночь в хостеле', 'Ніч у хостелі'),
  hostelDesc: r('Здоровье до 100', 'Здоров’я до 100'),
  bench: r('Поспать на лавке', 'Поспати на лавці'),
  benchDesc: r('Бесплатно. Здоровье 50, но бабушка что-то почует', 'Безкоштовно. Здоров’я 50, але бабуся щось відчує'),
  ups: r('Прокачка', 'Прокачування'),
  upsDesc: r('Вкладывай в себя, как советовал Альберт', 'Вкладай у себе, як радив Альберт'),
  stall: r('Чайный лоток наторговал', 'Чайний лоток наторгував'),
  collect: r('Забрать', 'Забрати'),
  lvl: r('ур. {n}', 'рів. {n}'),
  max: r('Максимум', 'Максимум'),
  next: r('Дальше', 'Далі'),
  nextEp: r('В следующем эпизоде', 'У наступному епізоді'),
  goNext: r('Смотреть дальше', 'Дивитися далі'),
  needCash: r('Нужно {n} £', 'Потрібно {n} £'),
  check: r('Проверить', 'Перевірити'),
  wrong: r('Не совсем. Подсказка: {h}', 'Не зовсім. Підказка: {h}'),
  nameQ: r('Как тебя зовут?', 'Як тебе звати?'),
  namePh: r('Твоё имя', 'Твоє ім’я'),
  ok: r('Готово', 'Готово'),
  epDone: r('Эпизод пройден!', 'Епізод пройдено!'),
  zinaWrites: r('Баба Зина пишет', 'Баба Зіна пише'),
  toHub: r('К истории', 'До історії'),
  soon: r('скоро', 'незабаром'),
  pastDone: r('Пройдена · {n} эпизодов', 'Пройдено · {n} епізодів'),
  startChapter: r('Начать главу {n}', 'Почати розділ {n}'),
  reset: r('Начать историю заново', 'Почати історію заново'),
  resetSure: r('Точно? Нажми ещё раз', 'Точно? Натисни ще раз'),
  learnTap: r('Нажми на слово, чтобы послушать', 'Натисни на слово, щоб послухати'),
  shiftStart: r('Начать смену', 'Почати зміну'),
  shiftIntro: r('Клиенты заказывают по-английски. Выбери, что им дать. Быстро: очередь ждёт!', 'Клієнти замовляють англійською. Обери, що їм дати. Швидко: черга чекає!'),
  shiftOver: r('Смена окончена!', 'Зміну завершено!'),
  shiftRes: r('Правильно: {c} из {n}', 'Правильно: {c} з {n}'),
  earned: r('Заработано', 'Зароблено'),
  again: r('Ещё смену', 'Ще зміну'),
  please: r('{w}, please!', '{w}, please!'),
  shiftIntroHard: r('Час пик! Клиенты заказывают сразу по несколько штук и с пожеланиями. Слушай внимательно: сколько, что и без чего.', 'Година пік! Клієнти замовляють одразу по кілька штук і з побажаннями. Слухай уважно: скільки, що і без чого.'),
  jobLevel: r('Сложность: глава {n}', 'Складність: розділ {n}'),
  sec: r('сек на клиента', 'сек на клієнта'),
  tooSlow: r('не успел = −1 £', 'не встиг = −1 £'),
  leftAngry: r('Клиент ушёл! −1 £', 'Клієнт пішов! −1 £'),
  missed: r('ушли: {n}', 'пішли: {n}'),
  tip: r('Комбо! +1 £ чаевых', 'Комбо! +1 £ чайових'),
  intro: r('Внучек, ты же в Лондорфе? Позвони бабушке!', 'Онучку, ти ж у Лондорфі? Подзвони бабусі!'),
  other: r('Другие игры', 'Інші ігри'),
  home: r('Главная', 'Головна'),
  power: r('Сила', 'Сила'),
  powerFull: r('Полная! Можно играть', 'Повна! Можна грати'),
  powerOver: r('Больше 100%: это бонус за уроки', 'Понад 100%: це бонус за уроки'),
  powerNext: r('Копится, пока тебя нет в игре: +10% через {t}', 'Накопичується, поки тебе немає в грі: +10% через {t}'),
  needKeys: r('Ключи для эпизода: {n} из {m}', 'Ключі для епізоду: {n} з {m}'),
  needKeysHint: r('Ключи дают за каждый урок в играх', 'Ключі дають за кожен урок в іграх'),
  getKeys: r('Добыть ключи', 'Здобути ключі'),
  keysLeft: r('ещё 🔑 {n}', 'ще 🔑 {n}'),
  keys: r('Ключи', 'Ключі'),
  chapterProg: r('Пройдено {n} из {m}', 'Пройдено {n} з {m}'),
  start: r('Начать', 'Почати'),
  free: r('бесплатно', 'безкоштовно'),
  earnHint: r('Заработай фунты у Эша, внизу экрана', 'Зароби фунти в Еша, внизу екрана'),
  lessonHint: r('Каждый урок в играх даёт энергетик ⚡ (+10% силы)', 'Кожен урок в іграх дає енергетик ⚡ (+10% сили)'),
  drinks: r('Энергетики', 'Енергетики'),
  drink: r('Выпить +{n}%', 'Випити +{n}%'),
  drinkFull: r('Сила полная, энергетики ждут', 'Сила повна, енергетики чекають'),
  drinkNone: r('Энергетики дают за уроки в играх', 'Енергетики дають за уроки в іграх'),
  drinkDone: r('Глоток! +{n}% силы', 'Ковток! +{n}% сили'),
  wayDrink: r('Выпить энергетик', 'Випити енергетик'),
  wayDrinkDesc: r('+{n}% силы · у тебя {m}', '+{n}% сили · у тебе {m}'),
  needPower: r('Для эпизода нужно {n}% силы', 'Для епізоду потрібно {n}% сили'),
  wayWait: r('Подождать', 'Зачекати'),
  wayWaitDesc: r('Выйди из игры: сила наберётся за {t}', 'Вийди з гри: сила набереться за {t}'),
  wayLesson: r('Пройти урок', 'Пройти урок'),
  wayLessonDesc: r('+{n} энергетик ⚡ и ключ за каждую игру', '+{n} енергетик ⚡ і ключ за кожну гру'),
  wayBuy: r('Ящик энергетиков ×10', 'Ящик енергетиків ×10'),
  wayBuyDesc: r('Хватит на полный бак', 'Вистачить на повний бак'),
  wayBuyErr: r('Покупка пока не работает: скоро включим', 'Покупка поки не працює: скоро ввімкнемо'),
  alertHungry: r('Внук голодный', 'Онук голодний'),
  alertSick: r('Внук заболел', 'Онук захворів'),
  alertGo: r('Открой «Мой внук» и накорми его', 'Відкрий «Мій онук» і нагодуй його'),
  me: r('Мой внук', 'Мій онук'),
  meWhere: r('Порт-Хэппи. Мечтает о Лондорфе', 'Порт-Хепі. Мріє про Лондорф'),
  meZina: r('Это мой внук! Полиглот! Ну... почти.', 'Це мій онук! Поліглот! Ну... майже.'),
  upsLocked: r('Откроется в эпизоде «Совет Альберта»', 'Відкриється в епізоді «Порада Альберта»'),
  chapterComplete: r('Глава пройдена!', 'Розділ пройдено!'),
  nextChapter: r('Следующая глава', 'Наступний розділ'),
  toChapter: r('Вернуться к главе', 'Повернутися до розділу'),
  writePh: r('Пиши по-английски', 'Пиши англійською'),
  listen: r('Послушать', 'Послухати'),
  lostTitle: r('Жизни кончились', 'Життя скінчилися'),
  lostText: r('Три ошибки, эпизод не пройден. Всё, что в нём случилось, отменилось. Сила и ключи потрачены: попробуй ещё раз, когда наберёшь.', 'Три помилки, епізод не пройдено. Усе, що в ньому сталося, скасовано. Сила й ключі витрачені: спробуй ще раз, коли набереш.'),
  lostAgain: r('К главе', 'До розділу'),
  livesHint: r('С этой главы у тебя 3 жизни на эпизод: ошибся три раза — начинай заново', 'З цього розділу в тебе 3 життя на епізод: помилився тричі — починай знову'),
};

/* ── Zina everywhere ─────────────────────────────────────── */

const ZINA = {
  noPower: r('Внучек, ты еле на ногах стоишь! Отдохни или поучи слова, а потом дальше.', 'Онучку, ти ледве на ногах стоїш! Відпочинь або повчи слова, а потім далі.'),
  chapterSmart: r('Мне Эш написал, что ты жулика по-английски раскусил! Горжусь!', 'Мені Еш написав, що ти шахрая англійською розкусив! Пишаюся!'),
  chapterScammed: r('Сало дошло? Ешь и учи английский. И никому больше денег не давай!', 'Сало дійшло? Їж і вчи англійську. І нікому більше грошей не давай!'),
  hungry: r('Внучек, ты там не голодаешь? Голос какой-то худой. Сходи к этому своему Эшу, поешь!', 'Онучку, ти там не голодуєш? Голос якийсь худий. Сходи до того свого Еша, поїж!'),
  sick: r('Ты бледный какой-то! Ляг поспи, а то я сама приеду лечить. С банками!', 'Ти якийсь блідий! Ляж поспи, а то я сама приїду лікувати. З банками!'),
  tired: r('Опять до ночи сидишь? Спать надо, полиглот!', 'Знову до ночі сидиш? Спати треба, поліглоте!'),
  sus: r('{name}, ты мне врёшь. Я по глазам вижу. Даже через телефон.', '{name}, ти мені брешеш. Я по очах бачу. Навіть через телефон.'),
  rich: r('Ого, деньги завелись! Только Расти этому не показывай.', 'Ого, гроші завелися! Тільки Расті цьому не показуй.'),
  jobIntro: r('Работа — это хорошо! Только английский не путай: «чай» — это tea, а не «ти».', 'Робота — це добре! Тільки англійську не плутай: «чай» — це tea, а не «ти».'),
  jobGreat: r('Вот это мой внук! Все клиенты довольны! Гале расскажу.', 'Оце мій онук! Усі клієнти задоволені! Галі розкажу.'),
  jobOk: r('Неплохо! Но дед твой в твои годы считал быстрее. Ещё смену!', 'Непогано! Але дід твій у твої роки рахував швидше. Ще зміну!'),
  jobBad: r('Ой, внучек... Ты что там людям наливаешь? Учи слова!', 'Ой, онучку... Ти що там людям наливаєш? Учи слова!'),
  upsIntro: r('Альберт дело говорит: в себя вкладывай. Только не в ерунду!', 'Альберт діло каже: у себе вкладай. Тільки не в дурниці!'),
  buy_phrasebook: r('Книжку купил? Наконец-то! Читай перед сном, а не тикток.', 'Книжку купив? Нарешті! Читай перед сном, а не тікток.'),
  buy_thermos: r('Термос — вещь! Чай с собой носи, а то простудишься.', 'Термос — річ! Чай із собою носи, а то застудишся.'),
  buy_stall: r('Свой бизнес! Весь в прабабку, она семечками торговала.', 'Свій бізнес! Увесь у прабабцю, вона насінням торгувала.'),
  buy_sneakers: r('Кроссовки взял? Бери на размер больше, нога растёт!', 'Кросівки взяв? Бери на розмір більше, нога росте!'),
  eat: r('Поел? Молодец! А то я уже посылку собирать хотела.', 'Поїв? Молодець! А то я вже посилку збирати хотіла.'),
  bank: r('В копилку отложил? Вот это правильно! Билет сам себя не купит.', 'У скарбничку відклав? Оце правильно! Квиток сам себе не купить.'),
};

/** Zina's line for the hub: what worries her most right now. */
function zinaMood(s: StoryState, fallback: L): { text: L; mood?: 'angry' | 'shock' } {
  if (s.health <= 30) return { text: ZINA.sick, mood: 'shock' };
  if (s.food <= 20) return { text: ZINA.hungry, mood: 'shock' };
  if (s.sus >= 60) return { text: ZINA.sus, mood: 'angry' };
  return { text: fallback };
}

/** A small card where Zina comments on what the player is doing. */
function ZinaSays({ text, mood }: { text: L; mood?: string }) {
  const tx = useTx();
  return (
    <div className="st-zina-says" key={text.ru}>
      <span className="st-zina-av"><img src={`${IMG}${mood === 'angry' ? 'zina-sly-face' : 'zina-face'}.webp`} alt="" />{mood && <i className="st-mood-badge">{mood === 'angry' ? '😤' : '😱'}</i>}</span>
      <div className="st-zina-text"><div className="st-who">{tx(WHO_ZINA)}</div>{tx(text)}</div>
    </div>
  );
}
const WHO_ZINA = r('Баба Зина', 'Баба Зіна');

/* ── faces ────────────────────────────────────────────────── */

const WHO: Record<Who, { name: L; c: string; emoji?: string }> = {
  zina: { name: r('Баба Зина', 'Баба Зіна'), c: 'orange' },
  me: { name: r('{name}', '{name}'), c: 'blue' },
  ash: { name: r('Эш', 'Еш'), c: 'green', emoji: '🧔🏽' },
  ashHurt: { name: r('Эш', 'Еш'), c: 'green', emoji: '🤕' },
  rusty: { name: r('Расти', 'Расті'), c: 'pink', emoji: '🕶️' },
  albert: { name: r('Альберт', 'Альберт'), c: 'teal', emoji: '👴🏻' },
  stewardess: { name: r('Стюардесса', 'Стюардеса'), c: 'blue', emoji: '👩🏼‍✈️' },
  captain: { name: r('Капитан', 'Капітан'), c: 'primary', emoji: '👨🏻‍✈️' },
  clerk: { name: r('Багажная служба', 'Багажна служба'), c: 'yellow', emoji: '👩🏾‍💼' },
  gary: { name: r('Голубь Гэри', 'Голуб Гері'), c: 'red', emoji: '🐦' },
  speaker: { name: r('Объявление', 'Оголошення'), c: 'primary', emoji: '📢' },
  ai: { name: r('Нейросеть', 'Нейромережа'), c: 'teal', emoji: '🤖' },
  jogger: { name: r('Бегун', 'Бігун'), c: 'green', emoji: '🏃🏽‍♂️' },
  police: { name: r('Офицер Бакстер', 'Офіцер Бакстер'), c: 'blue', emoji: '👮🏻‍♂️' },
  inspector: { name: r('Санинспектор', 'Санінспектор'), c: 'yellow', emoji: '🧑🏻‍🔬' },
  angela: { name: r('Анжела', 'Анжела'), c: 'pink', emoji: '🧚🏼‍♀️' },
  penny: { name: r('Мисс Пенни', 'Міс Пенні'), c: 'primary', emoji: '👩🏻‍🏫' },
  doris: { name: r('Бабушка Дорис', 'Бабуся Доріс'), c: 'orange', emoji: '👵🏻' },
  consul: { name: r('Консул', 'Консул'), c: 'teal', emoji: '🧑🏻‍💼' },
  master: { name: r('Мастер Раджеш', 'Майстер Раджеш'), c: 'yellow', emoji: '🧑🏾‍🔧' },
  tourist: { name: r('Туристка', 'Туристка'), c: 'pink', emoji: '👩🏼‍🦰' },
  customer: { name: r('Клиент', 'Клієнт'), c: 'blue', emoji: '🧑🏻' },
  journalist: { name: r('Журналист Тарас', 'Журналіст Тарас'), c: 'orange', emoji: '🎙️' },
  student: { name: r('Студентка Ли', 'Студентка Лі'), c: 'teal', emoji: '👩🏻‍🎓' },
  fisher: { name: r('Рыбак Тед', 'Рибалка Тед'), c: 'blue', emoji: '🎣' },
  auctioneer: { name: r('Ведущий аукциона', 'Ведучий аукціону'), c: 'red', emoji: '🔨' },
  manager: { name: r('Мистер Грант, начальник', 'Містер Грант, начальник'), c: 'primary', emoji: '🧑🏼‍💼' },
  birch: { name: r('Миссис Бёрч, санинспектор', 'Місіс Берч, санінспекторка'), c: 'teal', emoji: '👩🏼‍⚕️' },
  doctor: { name: r('Доктор Патель', 'Лікарка Патель'), c: 'blue', emoji: '👩🏽‍⚕️' },
  examiner: { name: r('Экзаменатор', 'Екзаменаторка'), c: 'primary', emoji: '👩🏻‍💻' },
  radio: { name: r('Голос в наушнике', 'Голос у навушнику'), c: 'yellow', emoji: '📻' },
  seller: { name: r('Продавец', 'Продавець'), c: 'green', emoji: '🧑🏽‍🔧' },
  narrator: { name: r('', ''), c: 'primary' },
};

/** The grandson (the player): picture made in Zina's style (Orest, 2026-12-10). */
function Grandson({ size = 44 }: { size?: number }) {
  return <img className="st-face-svg st-face-photo" src={`${IMG}me-face.webp`} width={size} height={size} alt="" />;
}

/**
 * Main characters drawn in Zina's style. In the chat they stand next to their line cut out, without a background,
 * like Zina on the chapter card (`public/story/<who>.webp`; Orest, 2026-12-10). Side characters keep their emoji sketches.
 */
const PHOTO = new Set<Who>(['zina', 'me', 'ash', 'albert', 'penny', 'clerk', 'rusty', 'gary', 'police', 'birch', 'doctor', 'ashHurt']);

function Face({ who, size = 44, mood }: { who: Who; size?: number; mood?: string }) {
  const w = WHO[who];
  const cls = `st-face${mood ? ` mood-${mood}` : ''}`;
  const badge = mood === 'angry' ? '😤' : mood === 'shock' ? '😱' : null;
  if (PHOTO.has(who)) {
    const src = who === 'zina' && mood === 'angry' ? 'zina-sly' : who === 'ashHurt' ? 'ash-hospital' : who;
    return (
      <span className={`st-figure-wrap${mood ? ` mood-${mood}` : ''}`} style={{ width: size * 1.7, height: size * 2 }}>
        <img className="st-figure" src={`${IMG}${src}.webp`} alt="" />
        {badge && <i className="st-mood-badge">{badge}</i>}
      </span>
    );
  }
  return (
    <span className={cls} style={{ width: size, height: size, background: `var(--${w.c}-soft)`, fontSize: size * 0.52 }}>{w.emoji}</span>
  );
}

const Speaker = ({ text, voice = 'f' }: { text: string; voice?: string }) => (
  <button className="st-say" aria-label="play" onClick={(e) => { e.stopPropagation(); haptic.tap(); void speak(text, 'en-GB', 0.85, voice); }}>
    <svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
  </button>
);

/* ── bits ─────────────────────────────────────────────────── */

function fmtTime(ms: number) {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function useNow(every = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), every); return () => window.clearInterval(id); }, [every]);
  return now;
}

/** The power tank: fills to 100% by waiting, glows when lessons pushed it past 100%. */
export function PowerBar({ s, now, compact }: { s: StoryState; now: number; compact?: boolean }) {
  const tx = useTx();
  const p = livePower(s, now);
  const over = p.value > p.cap;
  const fast = boosted(s, now);
  return (
    <div className={`st-power${over ? ' over' : ''}${compact ? ' compact' : ''}`}>
      <div className="st-power-top">
        <span className="st-power-lbl"><Ico name="power" /> {tx(UI.power)}</span>
        {fast && <span className="st-boost">x2 · {fmtTime(s.boostUntil - now)}</span>}<b>{p.value}%{p.cap > POWER_CAP ? <small> / {p.cap}</small> : null}</b>
      </div>
      <div className="st-power-bar"><i style={{ width: `${Math.min(100, (p.value / p.cap) * 100)}%` }} />{over && <em style={{ width: `${Math.min(100, ((p.value - p.cap) / p.cap) * 100)}%` }} />}</div>
      {!compact && <div className="st-power-sub">{p.full ? (over ? tx(UI.powerOver) : tx(UI.powerFull)) : tx(UI.powerNext, { t: fmtTime(p.nextIn) })}</div>}
      {!compact && <DrinkRow s={s} />}
    </div>
  );
}

/** ⚡ Energy drinks under the power bar: how many there are and «Выпить +10%» while power is not full. */
export function DrinkRow({ s }: { s: StoryState }) {
  const tx = useTx();
  const [busy, setBusy] = useState(false);
  const [pop, setPop] = useState(0);
  const full = s.power >= POWER_CAP;
  const can = !full && s.drinks > 0 && !busy;
  const drink = async () => {
    if (!can) { haptic.error(); return; }
    setBusy(true);
    try { await story.drink(); haptic.success(); setPop((n) => n + 1); }
    catch (e) {
      haptic.error();
      const code = storyError(e);
      toast(code === 'NO_DRINKS' ? tx(UI.drinkNone) : code === 'POWER_FULL' ? tx(UI.drinkFull) : tx(UI.netErr), 'error');
    } finally { setBusy(false); }
  };
  return (
    <div className={`st-drinks${s.drinks > 0 ? '' : ' empty'}`}>
      <span className="st-drinks-ico" key={pop}><Ico name={s.drinks > 0 ? 'drink' : 'drinkempty'} /></span>
      <span className="st-drinks-text">
        <b>{tx(UI.drinks)} ×{s.drinks}</b>
        <small>{s.drinks === 0 ? tx(UI.drinkNone) : full ? tx(UI.drinkFull) : tx(UI.drinkDone, { n: DRINK_POWER })}</small>
      </span>
      <button className="st-drink-btn" disabled={!can} onClick={(e) => { e.stopPropagation(); void drink(); }} data-vibe>
        {tx(UI.drink, { n: DRINK_POWER })}
      </button>
      {pop > 0 && <span className="st-drink-pop" key={`p${pop}`}>+{DRINK_POWER}%</span>}
    </div>
  );
}

function Fx({ fx }: { fx: Effects }) {
  const parts: [string, number, string][] = [];
  if (fx.money) parts.push(['£', fx.money, 'green']);
  if (fx.health) parts.push(['❤', fx.health, 'red']);
  if (fx.food) parts.push(['🍗', fx.food, 'orange']);
  if (fx.energy) parts.push(['💪', fx.energy, 'yellow']);
  if (fx.bank) parts.push(['🫙', fx.bank, 'teal']);
  if (fx.sus) parts.push(['👵', fx.sus, 'pink']);
  if (!parts.length) return null;
  return (
    <span className="st-fx-row">
      {parts.map(([ico, v, c]) => {
        const good = ico === '👵' ? v < 0 : v > 0;
        return <span key={ico} className={`st-fx ${good ? 'good' : 'bad'} c-${c}`}>{ico} {v > 0 ? `+${v}` : v}</span>;
      })}
    </span>
  );
}

/** Shown when an episode costs more power than the player has: three plain ways out. */
function PowerSheet({ s, now, need, onClose }: { s: StoryState; now: number; need: number; onClose: () => void }) {
  const tx = useTx();
  const navigate = useNavigate();
  const wait = waitFor(s, need, now);
  const { run, busy } = useAction();
  const [err, setErr] = useState(false);
  useEffect(() => { if (livePower(s, now).value >= need) onClose(); }, [s, now, need, onClose]);
  const buy = async () => {
    try { await run('shop_buy', { p_item: 'story_power' }, { silent: true }); haptic.success(); await story.sync().catch(() => undefined); }
    catch { haptic.error(); setErr(true); }
  };
  const [drinking, setDrinking] = useState(false);
  const drink = async () => {
    if (drinking) return;
    setDrinking(true);
    try { await story.drink(); haptic.success(); }
    catch { haptic.error(); toast(tx(UI.netErr), 'error'); }
    finally { setDrinking(false); }
  };
  return (
    <div className="st-sheet-bg" onClick={onClose}>
      <div className="st-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="st-sheet-handle" />
        <ZinaSays text={ZINA.noPower} />
        <PowerBar s={s} now={now} />
        <div className="st-sheet-need">{tx(UI.needPower, { n: need })}</div>
        {s.drinks > 0 && (
          <button className="st-way st-way-drink" disabled={drinking} onClick={drink} data-vibe>
            <span className="st-way-ico gold"><Ico name="drink" /></span>
            <span className="st-way-text"><b>{tx(UI.wayDrink)}</b><small>{tx(UI.wayDrinkDesc, { n: DRINK_POWER, m: s.drinks })}</small></span>
            <span className="st-tag">›</span>
          </button>
        )}
        <button className="st-way" disabled>
          <span className="st-way-ico">⏳</span>
          <span className="st-way-text"><b>{tx(UI.wayWait)}</b><small>{tx(UI.wayWaitDesc, { t: fmtTime(wait) })}</small></span>
        </button>
        <button className="st-way" onClick={() => { haptic.tap(); navigate('/play'); }}>
          <span className="st-way-ico green">📚</span>
          <span className="st-way-text"><b>{tx(UI.wayLesson)}</b><small>{tx(UI.wayLessonDesc, { n: LESSON_DRINKS })}</small></span>
          <span className="st-tag">›</span>
        </button>
        <button className="st-way" disabled={busy} onClick={buy}>
          <span className="st-way-ico gold"><Ico name="drinkpack" /></span>
          <span className="st-way-text"><b>{tx(UI.wayBuy)}</b><small>{err ? tx(UI.wayBuyErr) : tx(UI.wayBuyDesc)}</small></span>
          <span className="st-price">{POWER_PRICE} ⏳</span>
        </button>
      </div>
    </div>
  );
}

/* ── chapter screen ───────────────────────────────────────── */

function Hub() {
  const s = useStory();
  const tx = useTx();
  const navigate = useNavigate();
  const location = useLocation();
  const now = useNow();
  const justDone = (location.state as { justDone?: string } | null)?.justDone;
  const [sheetNeed, setSheetNeed] = useState(0);
  const p = livePower(s, now);
  const has = (id: string) => s.done.includes(id);
  const jobOpen = has('c1e6');
  const CH = currentChapter(s.done);
  const stallClosed = stallClosedIn(CH.n);
  const pastChapters = CHAPTERS.filter((c) => c.n < CH.n);
  const lastDone = [...CH.episodes].reverse().find((e) => has(e.id));
  const chapterDone = allDone(s.done);
  const current = CH.episodes.find((e) => !has(e.id));
  const doneCount = CH.episodes.filter((e) => has(e.id)).length;
  const heroLine = zinaMood(s, lastDone ? lastDone.zinaAfter : CH.intro ?? UI.intro);
  const closeSheet = useCallback(() => setSheetNeed(0), []);

  // The checkmark animation plays once; clear the flag so a reload does not replay it.
  useEffect(() => {
    if (!justDone) return;
    const id = window.setTimeout(() => navigate('/story', { replace: true, state: null }), 2600);
    return () => window.clearTimeout(id);
  }, [justDone, navigate]);

  const game = chapterGame(CH.n);
  const startGame = useStartMode();
  // The server opens the episode (order, power and keys are checked and taken there).
  const [opening, setOpening] = useState(false);
  const open = async (ep: Episode) => {
    if (opening) return;
    if (s.current === ep.id) { haptic.tap(); navigate(`/story/ep/${ep.id}`); return; }
    if (ep.needMoney && s.money < ep.needMoney) { haptic.error(); return; }
    if ((ep.needKeys ?? 0) > s.keys) { startGame(game); return; }
    if (s.power < ep.cost) { haptic.error(); setSheetNeed(ep.cost); return; }
    setOpening(true);
    try {
      await story.start(ep.id);
      haptic.tap();
      navigate(`/story/ep/${ep.id}`);
    } catch (e) {
      haptic.error();
      const code = storyError(e);
      if (code === 'NOT_ENOUGH_POWER') setSheetNeed(ep.cost);
      else if (code === 'NOT_ENOUGH_KEYS') startGame(game);
      else toast(tx(code === 'SERVER' ? UI.netErr : UI.epErr), 'error');
      void story.sync().catch(() => undefined);
    } finally { setOpening(false); }
  };

  return (
    <Page name="story" exactBack back="/">
      <main className="st-hub">
        <div className="wt-header">
          <div className="wt-back" role="button" onClick={() => navigate('/')}><IconBack /> <span>{tx(UI.home)}</span></div>
          {/* Keys sit next to the grandson and his pounds (Orest, 2026-12-10); tapping them opens the chapter's game. */}
          <div className="st-top-right">
            <button className="st-me-btn st-keys-btn" onClick={() => { haptic.tap(); startGame(game); }} aria-label={tx(UI.keys)}>
              <Ico name="key" /><span>{s.keys}</span>
            </button>
            <button className="st-me-btn" onClick={() => { haptic.tap(); navigate('/story/me'); }}>
              <Grandson size={30} /><span>£ {s.money}</span>
            </button>
          </div>
        </div>

        <section className="st-hero">
          <div className="st-hero-bg" />
          <img className="st-hero-zina" src={`${IMG}zina.webp`} alt="" />
          <div className="st-hero-text">
            <div className="st-kicker">{tx(UI.chapter, { n: CH.n })}</div>
            <h1>{tx(CH.title)}</h1>
            <div className={`st-hero-bubble${heroLine.mood ? ` mood-${heroLine.mood}` : ''}`} key={heroLine.text.ru}>{tx(heroLine.text)}</div>
          </div>
        </section>

        <div className="wt-card st-chapter-meta">
          <PowerBar s={s} now={now} />
          <SusMeter sus={s.sus} />
          {tg?.initDataUnsafe.user?.id === OWNER_TG && (
            <button className="st-dev" onClick={() => { haptic.success(); void story.devRefill().catch(() => toast(tx(UI.netErr), 'error')); }}>🛠 Тест: +50 🔑, +10 ⚡ и сила 100%</button>
          )}
          <div className="st-chapter-prog">
            <span>{tx(UI.chapterProg, { n: doneCount, m: CH.episodes.length })}</span>
            <div className="wt-progress"><i style={{ width: `${(doneCount / CH.episodes.length) * 100}%` }} /></div>
          </div>
        </div>

        {(s.food <= 20 || s.health <= 30) && (
          <div className="wt-card tap st-alert" onClick={() => navigate('/story/me')}>
            <span>{s.health <= 30 ? '🤒' : '🍗'}</span>
            <div className="st-row-main"><b>{s.health <= 30 ? tx(UI.alertSick) : tx(UI.alertHungry)}</b><small>{tx(UI.alertGo)}</small></div>
            <span className="st-tag">›</span>
          </div>
        )}

        {CH.n >= 2 && !chapterDone && (
          <div className="wt-card st-lives-hint"><b>❤️</b><span>{tx(UI.livesHint)}</span></div>
        )}

        {chapterDone && (
          <div className="wt-card st-chapter-next">
            <div className="st-kicker">{tx(UI.chapter, { n: NEXT_TEASER.n })} · {tx(UI.soon)}</div>
            <div className="st-chapter-next-title">{tx(NEXT_TEASER.title)}</div>
            <div className="st-row-sub">{tx(NEXT_TEASER.goal)}</div>
            <ZinaSays text={NEXT_TEASER.zina} />
          </div>
        )}

        {pastChapters.map((c) => (
          <div key={c.n} className="st-past">
            <span className="st-check">✓</span>
            <div><b>{tx(UI.chapter, { n: c.n })} · {tx(c.title)}</b><small>{tx(UI.pastDone, { n: c.episodes.length })}</small></div>
          </div>
        ))}

        <div className="st-path">
          {CH.episodes.map((ep, i) => {
            const done = has(ep.id);
            const isCur = ep === current;
            const locked = !done && !isCur;
            const short = isCur && ep.needMoney && s.money < ep.needMoney;
            const needK = ep.needKeys ?? 0;
            const shortKeys = isCur && !short && needK > s.keys;
            const anim = justDone === ep.id ? ' just' : isCur && justDone ? ' unlocking' : '';
            return (
              <div key={ep.id} className={`st-ep${done ? ' done' : ''}${isCur ? ' cur' : ''}${locked ? ' locked' : ''}${ep.needMoney ? ' boss' : ''}${anim}`}>
                <div className="st-ep-num">{done ? <span className="st-check">✓</span> : locked ? <IconLock /> : i + 1}</div>
                <div className="st-ep-body">
                  <div className="st-ep-title">{tx(ep.title)}{locked && needK > 0 && <span className="st-ep-lockcost">🔑 {needK}</span>}</div>
                  <div className="st-ep-teaser">{tx(ep.teaser)}</div>
                  {isCur && shortKeys && (
                    <>
                      <div className="st-ep-games">
                        <div className="st-ep-games-top"><span>🔑 {tx(UI.needKeys, { n: s.keys, m: needK })}</span></div>
                        <div className="wt-progress"><i style={{ width: `${(s.keys / needK) * 100}%` }} /></div>
                        <div className="st-ep-games-hint">{tx(UI.needKeysHint)}</div>
                      </div>
                      <button className="wt-btn block big st-ep-play st-ep-games-btn" onClick={() => void open(ep)}>
                        <GameIcon id={game.id} size={26} /> {tx(UI.getKeys)}
                        <small className="st-cost">{tx(UI.keysLeft, { n: needK - s.keys })}</small>
                      </button>
                    </>
                  )}
                  {isCur && !shortKeys && (
                    <button className="wt-btn green block big st-ep-play" disabled={!!short} onClick={() => void open(ep)}>
                      {short ? tx(UI.needMoney, { n: ep.needMoney! }) : doneCount === 0 ? tx(UI.start) : tx(UI.play)}
                      {!short && <small className="st-cost">{ep.cost ? `💪 ${ep.cost}%` : tx(UI.free)}{needK ? ` · 🔑 ${needK}` : ''}</small>}
                    </button>
                  )}
                  {short && <div className="st-ep-hint">{tx(UI.earnHint)}</div>}
                </div>
              </div>
            );
          })}
        </div>

        {jobOpen && (
          <>
            <h2 className="wt-section-title">{tx(UI.sideJobs)}</h2>
            {stallClosed ? (
              // Chapters 9–10 (specs/004 4.3): the stall is closed by the health inspection; the fridge job instead.
              <div className="wt-card tap st-row st-closed" onClick={() => { haptic.tap(); navigate('/story/expiry'); }}>
                <span className="st-ico-big" style={{ background: 'var(--teal-soft, #DDF3F0)' }}>🧊</span>
                <div className="st-row-main"><div className="st-closed-sign">{tx(UI.jobClosed)}</div><div className="st-row-title">{tx(UI.expiry)}</div><div className="st-row-sub">{tx(UI.expiryDesc)}</div></div>
                <span className="st-tag">›</span>
              </div>
            ) : (
              <div className="wt-card tap st-row" onClick={() => { haptic.tap(); navigate('/story/job'); }}>
                <span className="st-ico-big" style={{ background: 'var(--green-soft)' }}>🥙</span>
                <div className="st-row-main"><div className="st-row-title">{tx(UI.job)}</div><div className="st-row-sub">{tx(UI.jobDesc, { n: clientPay(s) * 8 + 4 })}</div></div>
                <span className="st-tag">›</span>
              </div>
            )}
            {CH.n === 11 && (
              <div className="wt-card tap st-row" onClick={() => { haptic.tap(); navigate('/story/expiry'); }}>
                <span className="st-ico-big" style={{ background: 'var(--teal-soft, #DDF3F0)' }}>🧊</span>
                <div className="st-row-main"><div className="st-row-title">{tx(UI.expiry)}</div><div className="st-row-sub">{tx(UI.expiryHard)}</div></div>
                <span className="st-tag">›</span>
              </div>
            )}
          </>
        )}
        {p.value < p.cap && <div className="st-foot-hint">{tx(UI.lessonHint)}</div>}
      </main>
      {sheetNeed > 0 && <PowerSheet s={s} now={now} need={sheetNeed} onClose={closeSheet} />}
    </Page>
  );
}

/* ── episode player ───────────────────────────────────────── */

type Item =
  | { t: 'scene'; place: L; bg: string }
  | { t: 'say'; who: Who; text: L; mood?: string; big?: boolean }
  | { t: 'en'; who: Who; en: string; tr: L }
  | { t: 'sign'; title: L; en: string; tr: L; img?: string }
  | { t: 'exam'; title: L; score: number; total: number; passed: boolean }
  | { t: 'learn'; title: L; words: { en: string; tr: L }[] }
  | { t: 'fx'; fx: Effects; text: L }
  | { t: 'answer'; text: L | string; en?: boolean; fx?: Effects };

const isInteractive = (s: Step) => s.k === 'pick' || s.k === 'build' || s.k === 'choice' || s.k === 'name' || s.k === 'write' || s.k === 'exam';

/** Lives in an episode from chapter 2 on. */
const LIVES = 3;

/** Typed answers: case, apostrophes, punctuation and extra spaces do not matter. */
const norm = (v: string) => v.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Moves through passive steps until one needs a tap or an answer. Scenes and branches pass through on their own. */
function pump(queue: Step[], feed: Item[], flags: string[]): { queue: Step[]; feed: Item[] } {
  const q = [...queue];
  const f = [...feed];
  while (q.length) {
    const st = q[0];
    if (st.k === 'scene') { q.shift(); f.push({ t: 'scene', place: st.place, bg: st.bg }); continue; }
    if (st.k === 'if') { q.shift(); q.unshift(...(flags.includes(st.flag) ? st.then : st.else ?? [])); continue; }
    if (isInteractive(st)) break;
    q.shift();
    if (st.k === 'say') f.push({ t: 'say', who: st.who, text: st.text, mood: st.mood, big: st.big });
    else if (st.k === 'en') { f.push({ t: 'en', who: st.who, en: st.en, tr: st.tr }); void speak(st.en, 'en-GB', 0.85, voiceOf(st.who)); }
    else if (st.k === 'sign') f.push({ t: 'sign', title: st.title, en: st.en, tr: st.tr, img: st.img });
    else if (st.k === 'learn') f.push({ t: 'learn', title: st.title, words: st.words });
    else if (st.k === 'fx') { story.apply(st.fx); f.push({ t: 'fx', fx: st.fx, text: st.text }); }
    break;
  }
  return { queue: q, feed: f };
}

/**
 * The author's text (Orest, 2026-12-10: long grey italic paragraphs were heavy to read): a light card,
 * one sentence per line, «quoted words» in bold.
 */
function Narration({ text, big }: { text: string; big?: boolean }) {
  const lines = text.split(/(?<=[.!?…])\s+(?=[А-ЯЁІЇЄҐA-Z«"(0-9])/u).filter(Boolean);
  const bold = (line: string) => line.split(/(«[^»]+»)/).map((part, i) => (part.startsWith('«') ? <b key={i}>{part}</b> : part));
  return <div className={`st-narr${big ? ' big' : ''}`}>{lines.map((l, i) => <p key={i}>{bold(l)}</p>)}</div>;
}

function FeedItem({ it }: { it: Item }) {
  const tx = useTx();
  switch (it.t) {
    case 'scene':
      return <div className={`st-scene bg-${it.bg}`}><span>📍 {tx(it.place)}</span></div>;
    case 'say':
      if (it.who === 'narrator') return <Narration text={tx(it.text)} big={it.big} />;
      return (
        <div className={`st-msg${it.who === 'me' ? ' me' : ''}${it.who === 'zina' ? ' zina' : ''}`}>
          <Face who={it.who} mood={it.mood} />
          <div className={`st-bubble${it.mood ? ` mood-${it.mood}` : ''}`}>
            <div className="st-who">{tx(WHO[it.who].name)}</div>
            {tx(it.text)}
          </div>
        </div>
      );
    case 'en':
      return (
        <div className="st-msg en">
          <Face who={it.who} />
          <div className="st-bubble">
            <div className="st-who">{tx(WHO[it.who].name)}</div>
            <div className="st-en"><span>{it.en}</span><Speaker text={it.en} voice={voiceOf(it.who)} /></div>
            <div className="st-tr">{tx(it.tr)}</div>
          </div>
        </div>
      );
    case 'sign':
      return (
        <div className={`st-sign${it.img ? ' poster' : ''}`}>
          <div className="st-sign-title">{tx(it.title)}</div>
          {it.img && <img className="st-sign-img" src={`${IMG}${it.img}.webp`} alt="" />}
          <pre className="st-sign-en">{it.en}</pre>
          <Speaker text={it.en.replace(/\n/g, '. ')} />
          <div className="st-sign-tr">{tx(it.tr)}</div>
        </div>
      );
    case 'learn':
      return (
        <div className="st-learn">
          <div className="st-learn-title">📚 {tx(it.title)}</div>
          <div className="st-learn-sub">{tx(UI.learnTap)}</div>
          <div className="st-words">
            {it.words.map((w) => (
              <button key={w.en} className="st-word" onClick={(e) => { e.stopPropagation(); haptic.tap(); void speak(w.en, 'en-GB', 0.8); }}>
                <b>{w.en}</b><span>{tx(w.tr)}</span>
              </button>
            ))}
          </div>
        </div>
      );
    case 'exam':
      return (
        <div className={`st-exam-res${it.passed ? ' ok' : ''}`}>
          <small>Royal University of Ingleton · English Level Test</small>
          <b>{it.passed ? 'PASSED · Level A2' : 'NOT PASSED'}</b>
          <span>{it.score}/{it.total}</span>
        </div>
      );
    case 'fx':
      return <div className="st-fxline"><span>{tx(it.text)}</span><Fx fx={it.fx} /></div>;
    case 'answer':
      return (
        <div className="st-msg me">
          <Face who="me" />
          <div className="st-bubble">
            <div className="st-who">{tx(WHO.me.name)}</div>
            {it.en ? <div className="st-en"><span>{typeof it.text === 'string' ? it.text : tx(it.text)}</span></div> : tx(it.text)}
            {it.fx && <Fx fx={it.fx} />}
          </div>
        </div>
      );
  }
}

/**
 * «Бабушка подозревает» (Orest, 2026-12-10): always in sight so every lie feels risky. Grows with lies in the episodes,
 * Zina gets sly from 60%. Pulses when it changes.
 */
function SusMeter({ sus, compact }: { sus: number; compact?: boolean }) {
  const tx = useTx();
  const prev = useRef(sus);
  const [pulse, setPulse] = useState(0);
  useEffect(() => { if (sus !== prev.current) { prev.current = sus; setPulse((p) => p + 1); } }, [sus]);
  const level = sus >= 60 ? 'hot' : sus >= 30 ? 'warm' : 'calm';
  return (
    <div className={`st-sus ${level}${compact ? ' compact' : ''}`} key={pulse} data-pulse={pulse > 0 || undefined}>
      <img src={`${IMG}${sus >= 60 ? 'zina-sly-face' : 'zina-face'}.webp`} alt="" />
      <div className="st-sus-body">
        <div className="st-sus-top"><span>{tx(UI.susLabel)}</span><b>{sus}%</b></div>
        <div className="st-sus-bar"><i style={{ width: `${Math.max(3, sus)}%` }} /></div>
      </div>
    </div>
  );
}

/** A new episode (straight from the previous one's «Смотреть дальше») starts with a fresh player. */
function PlayerRoute() {
  const { id } = useParams();
  return <Player key={id} />;
}

function Player() {
  const { id } = useParams();
  const navigate = useNavigate();
  const tx = useTx();
  const s = useStory();
  // The prologue «Звонок бабули» (spec 002) plays here too: free, only in the phone, no server episode, no lives.
  const isPrologue = id === PROLOGUE_ID;
  const ep = isPrologue ? PROLOGUE : ALL_EPISODES.find((e) => e.id === id);
  const epCh = id ? chapterOfEpisode(id) : undefined;
  const [morning, setMorning] = useState(false);
  const [{ queue, feed }, setRun] = useState(() => (ep ? pump(ep.steps, [], story.get().flags) : { queue: [], feed: [] }));
  const [miss, setMiss] = useState<string | null>(null);
  const [built, setBuilt] = useState<number[]>([]);
  const [name, setName] = useState('');
  const [done, setDone] = useState(false);
  const finishing = useRef<Promise<void> | null>(null);
  const [opening, setOpening] = useState(false);
  const startGame = useStartMode();
  const endRef = useRef<HTMLDivElement>(null);
  const [start] = useState(() => ({ money: s.money, health: s.health, food: s.food, sus: s.sus, bank: s.bank }));
  // From chapter 2 on an episode has three lives: three wrong answers and it is lost (and paid for again).
  const hasLives = !!epCh && epCh.n >= 2;
  const [lives, setLives] = useState(LIVES);
  const [lost, setLost] = useState(false);
  const [typed, setTyped] = useState('');

  // Where players drop the story (Orest, 2026-12-10): opened, left half-way (closing the app counts), lost, finished.
  const track = useRef({ step: 0, total: ep?.steps.length ?? 0, ended: false, left: false });
  useEffect(() => { track.current.step = Math.max(0, (ep?.steps.length ?? 0) - queue.length); }, [ep, queue.length]);
  useEffect(() => {
    if (!ep) return;
    const send = (kind: string) => void rpc('story_track', { p_ep: ep.id, p_kind: kind, p_step: track.current.step, p_total: track.current.total }).catch(() => undefined);
    send('open');
    const leave = () => { if (!track.current.ended && !track.current.left) { track.current.left = true; send('leave'); } };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('pagehide', leave); leave(); };
  }, [ep]);
  const ended = (kind: 'finish' | 'lost') => {
    if (!ep || track.current.ended) return;
    track.current.ended = true;
    void rpc('story_track', { p_ep: ep.id, p_kind: kind, p_step: track.current.step, p_total: track.current.total }).catch(() => undefined);
  };

  const head = queue[0];
  const tiles = useMemo(() => (head?.k === 'build' ? shuffle([...head.answer, ...head.extra]) : []), [head]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [feed.length, head, miss, done]);
  // An episode plays only after the server opened it (paid): a direct link to another one goes back to the chapter.
  const { synced, current: openEp, done: doneEps } = s;
  useEffect(() => {
    if (!isPrologue && synced && ep && openEp !== ep.id && !doneEps.includes(ep.id) && !done && !lost) navigate('/story', { replace: true });
  }, [isPrologue, synced, openEp, doneEps, ep, done, lost, navigate]);
  // A listening question plays its phrase as soon as it shows up (the button replays it).
  useEffect(() => { if (head?.k === 'pick' && head.audio) void speak(head.audio, 'en-GB', 0.85, voiceOf(head.who ?? 'customer')); }, [head]);

  if (!ep) return null;

  const advance = (extra: Item[] = [], rest: Step[] = queue.slice(1)) => {
    setMiss(null);
    setBuilt([]);
    setTyped('');
    setRun(pump(rest, [...feed, ...extra], story.get().flags));
  };

  /** End of the prologue: a dark «На следующее утро…», then straight into episode 1 (no hub, no price). */
  const endPrologue = () => {
    setMorning(true);
    window.setTimeout(async () => {
      if (story.get().done.includes('c1e1')) { navigate('/story', { replace: true }); return; } // a replay from Settings
      try { await story.start('c1e1'); navigate('/story/ep/c1e1', { replace: true }); }
      catch { navigate('/story', { replace: true }); }
    }, 2600);
  };

  const next = () => {
    if (!queue.length && isPrologue) { if (!morning) { haptic.tap(); endPrologue(); } return; }
    if (!queue.length) {
      finishing.current = story.finish(ep.id);
      ended('finish');
      haptic.win();
      setDone(true);
      return;
    }
    haptic.tap();
    setRun(pump(queue, feed, story.get().flags));
  };

  /** A wrong answer: one life less (from chapter 2). Returns true when that was the last one. */
  const loseLife = () => {
    if (!hasLives) return false;
    const left = lives - 1;
    setLives(left);
    if (left > 0) return false;
    void story.fail();
    ended('lost');
    haptic.error();
    setLost(true);
    return true;
  };
  const wrong = (h: L) => { haptic.wrong(); if (loseLife()) return; setMiss(isPrologue ? `👵 ${tx(h)}` : tx(UI.wrong, { h: tx(h) })); };

  let panel: ReactNode = null;
  if (lost) {
    panel = (
      <div className="st-done st-lost">
        <div className="st-lost-hearts">{Array.from({ length: LIVES }, (_, i) => <Ico key={i} name="heartbroken" />)}</div>
        <div className="st-done-title">{tx(UI.lostTitle)}</div>
        <div className="st-lost-text">{tx(UI.lostText)}</div>
        <button className="wt-btn green big block" onClick={() => navigate('/story')}>{tx(UI.lostAgain)}</button>
      </div>
    );
  } else if (done) {
    const e = story.get();
    const total: Effects = { money: e.money - start.money, health: e.health - start.health, food: e.food - start.food, sus: e.sus - start.sus, bank: e.bank - start.bank };
    const last = !!epCh && ep === epCh.episodes[epCh.episodes.length - 1];
    const nextEp = !last && epCh ? epCh.episodes[epCh.episodes.indexOf(ep) + 1] : undefined;
    const block = !nextEp ? null : nextEp.needMoney && e.money < nextEp.needMoney ? 'money' : (nextEp.needKeys ?? 0) > e.keys ? 'keys' : e.power < nextEp.cost ? 'power' : null;
    const goNext = async (n: Episode) => {
      if (block === 'keys') { startGame(chapterGame(epCh!.n)); return; }
      if (block) { navigate('/story', { state: { justDone: ep.id } }); return; }
      setOpening(true);
      try {
        await finishing.current;
        await story.start(n.id);
        haptic.tap();
        navigate(`/story/ep/${n.id}`, { replace: true });
      } catch {
        navigate('/story', { state: { justDone: ep.id } });
      } finally { setOpening(false); }
    };
    panel = (
      <div className="st-done">
        <div className="st-done-title">{last ? '🎉 ' : ''}{tx(UI.epDone)}</div>
        <Fx fx={total} />
        <div className="st-call">
          <img src={`${IMG}zina-face.webp`} alt="" />
          <div><div className="st-who">{tx(UI.zinaWrites)}</div>{tx(ep.zinaAfter)}</div>
        </div>
        {nextEp ? (
          // The hook (Orest, 2026-12-10): what the next episode is about and a button that goes straight on, no menu in between.
          <>
            <div className="st-hook">
              <small>{tx(UI.nextEp)}</small>
              <b>{tx(nextEp.title)}</b>
              <p>{tx(nextEp.teaser)}</p>
              {(nextEp.needKeys ?? 0) > 0 && <span className="st-hook-cost"><Ico name="key" /> {nextEp.needKeys}</span>}
            </div>
            <button className="wt-btn green big block st-hook-go" disabled={opening} onClick={() => void goNext(nextEp)}>
              {block === 'keys' ? <><GameIcon id={chapterGame(epCh!.n).id} size={26} /> {tx(UI.getKeys)}</> : block === 'power' ? tx(UI.needPower, { n: nextEp.cost }) : block === 'money' ? tx(UI.needCash, { n: nextEp.needMoney ?? 0 }) : <>{tx(UI.goNext)} ›</>}
            </button>
            <button className="wt-btn ghost block" onClick={() => navigate('/story', { state: { justDone: ep.id } })}>{tx(UI.toHub)}</button>
          </>
        ) : (
          <button className="wt-btn green big block" onClick={() => navigate(last ? '/story/complete' : '/story', { state: { justDone: ep.id } })}>{tx(UI.next)}</button>
        )}
      </div>
    );
  } else if (!head) {
    panel = <button className="wt-btn green big block" onClick={next}>{tx(UI.next)}</button>;
  } else if (head.k === 'exam') {
    panel = <Exam key={queue.length} step={head} tx={tx} name={tx('{name}')} onDone={(res) => advance([{ t: 'exam', title: head.title, ...res }])} />;
  } else if (head.k === 'name') {
    panel = (
      <form className="st-name" onSubmit={(e) => { e.preventDefault(); const n = name.trim().slice(0, 20); if (!n) return; story.setName(n); haptic.right(); advance([{ t: 'answer', text: { ru: `Ба, это я, ${n}!`, uk: `Ба, це я, ${n}!` } }]); }}>
        <label>{tx(UI.nameQ)}</label>
        <input value={name} enterKeyHint="done" maxLength={20} placeholder={tx(UI.namePh)} onChange={(e) => setName(e.target.value)} />
        <button className="wt-btn green big block" disabled={!name.trim()}>{tx(UI.ok)}</button>
      </form>
    );
  } else if (head.k === 'write') {
    const check = () => {
      if (!typed.trim()) return;
      if (!head.answer.some((a) => norm(a) === norm(typed))) { setTyped(''); return wrong(head.hint); }
      haptic.right();
      const text = head.answer[0];
      void speak(text, 'en-GB', 0.85, voiceOf('me'));
      advance([{ t: 'answer', text, en: true }]);
    };
    panel = (
      <form className="st-ask" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <div className="st-q">✍️ {tx(head.q)}</div>
        <input className="st-write" value={typed} enterKeyHint="done" maxLength={80} autoCapitalize="off" autoCorrect="off" spellCheck={false}
          placeholder={tx(UI.writePh)} onChange={(e) => setTyped(e.target.value)} />
        <button className="wt-btn green big block" disabled={!typed.trim()}>{tx(UI.check)}</button>
        {miss && <div className="st-miss">{miss}</div>}
      </form>
    );
  } else if (head.k === 'pick') {
    const audio = head.audio;
    panel = (
      <div className="st-ask">
        <div className="st-q">{tx(head.q)}</div>
        {audio && (
          <button className="st-listen" onClick={() => { haptic.tap(); void speak(audio, 'en-GB', 0.85, voiceOf(head.who ?? 'customer')); }}>
            <svg viewBox="0 0 24 24" width="22" height="22"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" /><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            {tx(UI.listen)}
          </button>
        )}
        <div className="st-opts">
          {head.options.map((o, i) => (
            <button key={i} className="st-opt" onClick={() => {
              if (i !== head.answer) return wrong(head.hint);
              haptic.right();
              // `speak`: the grandson says the answer aloud in English (the prologue's «Okay!»).
              if (head.speak) void speak(head.speak, 'en-GB', 0.85, voiceOf('me'));
              advance(audio ? [{ t: 'en', who: head.who ?? 'customer', en: audio, tr: o }] : head.speak ? [{ t: 'answer', text: head.speak, en: true }] : [{ t: 'answer', text: o }]);
            }}>{tx(o)}</button>
          ))}
        </div>
        {miss && <div className="st-miss">{miss}</div>}
      </div>
    );
  } else if (head.k === 'build') {
    const words = built.map((i) => tiles[i]);
    panel = (
      <div className="st-ask">
        <div className="st-q">{tx(head.q)}</div>
        <div className="st-line">{words.length ? words.map((w, j) => <button key={j} className="st-tile on" onClick={() => setBuilt(built.filter((_, k) => k !== j))}>{w}</button>) : <span className="st-line-ph">…</span>}</div>
        <div className="st-tiles">
          {tiles.map((w, i) => <button key={i} className="st-tile" disabled={built.includes(i)} onClick={() => { haptic.tap(); setBuilt([...built, i]); }}>{w}</button>)}
        </div>
        <button className="wt-btn green big block" disabled={!built.length} onClick={() => {
          if (words.join(' ') !== head.answer.join(' ')) { setBuilt([]); return wrong(head.hint); }
          haptic.right();
          const joined = head.answer.join(' ');
          const text = /[.?!]$/.test(joined) ? joined : `${joined}.`;
          void speak(text, 'en-GB', 0.85, voiceOf('me'));
          advance([{ t: 'answer', text, en: true }]);
        }}>{tx(UI.check)}</button>
        {miss && <div className="st-miss">{miss}</div>}
      </div>
    );
  } else if (head.k === 'choice') {
    panel = (
      <div className="st-ask">
        <div className="st-q">{tx(head.q)}</div>
        <div className="st-opts">
          {head.options.map((o, i) => (
            <button key={i} className={`st-opt${o.en ? ' en' : ''}`} onClick={() => {
              if (o.miss) { haptic.wrong(); if (loseLife()) return; } else haptic.tap();
              if (o.en) void speak(tx(o.label), 'en-GB', 0.85, voiceOf('me'));
              if (o.fx) story.apply(o.fx);
              advance([{ t: 'answer', text: o.label, en: o.en, fx: o.fx }], [...o.then, ...queue.slice(1)]);
            }}>{tx(o.label)}</button>
          ))}
        </div>
      </div>
    );
  } else {
    panel = <button className="wt-btn green big block" onClick={next}>{tx(UI.next)}</button>;
  }

  const total = ep.steps.length;
  const left = queue.length;
  return (
    <Page name="story" exactBack back="/story" className="st-play-page">
      <div className="st-play">
        <div className="st-top">
          <button className="st-x" onClick={() => navigate('/story')} aria-label="close"><IconBack /></button>
          {isPrologue ? <CallTimer /> : <div className="st-top-title">{tx(ep.title)}</div>}
          {!isPrologue && <div className="st-top-stats">
            {hasLives
              ? <span className={`st-lives${lives < LIVES ? ' hit' : ''}`} key={lives}>{Array.from({ length: LIVES }, (_, i) => <Ico key={i} name={i < lives ? 'heart' : 'heartbroken'} />)}</span>
              : <span>❤{s.health}</span>}
            <span>£{s.money}</span>
          </div>}
        </div>
        <div className="st-top-bar"><i style={{ width: `${done ? 100 : Math.max(4, 100 - (left / Math.max(total, left)) * 100)}%` }} /></div>
        {!isPrologue && <SusMeter sus={s.sus} compact />}
        <div className="st-feed" onClick={() => { if (!done && !lost && head && !isInteractive(head)) next(); }}>
          {feed.map((it, i) => <div key={i} className="st-in"><FeedItem it={it} /></div>)}
          <div ref={endRef} />
        </div>
        <div className="st-panel">{panel}</div>
      </div>
      {morning && <div className="st-morning"><span>{tx(NEXT_MORNING)}</span></div>}
    </Page>
  );
}

/** «Идёт звонок» on top of the prologue: Zina's face, «Бабуля» and the talk time 00:01, 00:02… */
function CallTimer() {
  const { lang } = useI18n();
  const [from] = useState(() => Date.now());
  const now = useNow(1000);
  const sec = Math.max(0, Math.floor((now - from) / 1000));
  return (
    <div className="st-call">
      <img src={`${IMG}zina-face.webp`} alt="" />
      <b>{lang === 'uk' ? 'Бабуся' : 'Бабуля'}</b>
      <span>{String(Math.floor(sec / 60)).padStart(2, '0')}:{String(sec % 60).padStart(2, '0')}</span>
    </div>
  );
}

/* ── job while the stall is closed: «Срок годности» (Expiry.tsx) ── */

/** Chapters 9–10: Ash's stall is closed by the health inspection (specs/004 4.3). */
const stallClosedIn = (chapter: number) => chapter === 9 || chapter === 10;
/** Fridge level by chapter: 9 → 1, 10 → 2 (no Gary, he is lost), 11+ → 3. Dev server: /?expiry=N#/story/expiry. */
const expiryLevel = (chapter: number) => (chapter >= 11 ? 3 : chapter === 10 ? 2 : 1);

function ExpiryRoute() {
  const s = useStory();
  const tx = useTx();
  const ch = currentChapter(s.done).n;
  const dev = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('expiry')) || 0 : 0;
  return <Expiry level={dev || expiryLevel(ch)} tx={tx} closed={stallClosedIn(ch) || dev > 0 && dev < 3} />;
}

/** /story/job: Ash's rush hour, or the fridge job while the stall is closed. */
function JobRoute() {
  const s = useStory();
  const devRush = import.meta.env.DEV && new URLSearchParams(location.search).has('rush');
  if (!devRush && stallClosedIn(currentChapter(s.done).n)) return <Navigate to="/story/expiry" replace />;
  return <Job />;
}

/* ── job: rush hour at Ash's ──────────────────────────────── */
// Harder every chapter (orders in rush.ts). Each customer waits 10 s with a turn-signal «тик-так»;
// not served in time = −1 £ (money never drops below 0).

const CUSTOMERS = ['👩🏻', '🧔🏻', '👵🏼', '👨🏾', '👧🏼', '👮🏻‍♂️', '🧑🏽‍🎤', '👷🏻'];
const ROUNDS = 8;

function Job() {
  const s = useStory();
  const tx = useTx();
  const { lang } = useI18n();
  const l: keyof L = lang === 'uk' ? 'uk' : 'ru';
  const navigate = useNavigate();
  const now = useNow(100);
  // dev server only: /?rush=4#/story/job shows the chapter-4 difficulty
  const devCh = import.meta.env.DEV ? Number(new URLSearchParams(location.search).get('rush')) || 0 : 0;
  const chapter = devCh || currentChapter(s.done).n;
  const level = levelOf(chapter);
  const [phase, setPhase] = useState<'intro' | 'play' | 'end'>('intro');
  const [round, setRound] = useState(0);
  const [roundAt, setRoundAt] = useState(0);
  const [score, setScore] = useState({ c: 0, missed: 0, combo: 0, earned: 0 });
  const [flash, setFlash] = useState<{ i: number; ok: boolean } | null>(null);
  const [orders, setOrders] = useState<(Order & { who: string })[]>([]);

  const begin = () => {
    const pay = clientPay(s);
    const list: Order[] = level === 1
      ? shuffle(JOB_WORDS).slice(0, ROUNDS).map((w) => ({
          en: tx(UI.please, { w: w.en[0].toUpperCase() + w.en.slice(1) }),
          answer: w.tr[l],
          opts: shuffle([w.tr[l], ...shuffle(JOB_WORDS.filter((x) => x !== w)).slice(0, 3).map((x) => x.tr[l])]),
          pay,
        }))
      : Array.from({ length: ROUNDS }, () => makeOrder(chapter, l, pay));
    setOrders(list.map((o) => ({ ...o, who: CUSTOMERS[Math.floor(Math.random() * CUSTOMERS.length)] })));
    setRound(0); setScore({ c: 0, missed: 0, combo: 0, earned: 0 }); setRoundAt(Date.now()); setPhase('play');
  };

  const order = orders[round];
  useEffect(() => { if (phase === 'play' && order) void speak(order.en, 'en-GB', 0.85, voiceOfFace(order.who)); }, [phase, round]); // eslint-disable-line react-hooks/exhaustive-deps

  const left = phase === 'play' && !flash ? Math.max(0, CLIENT_MS - (now - roundAt)) : CLIENT_MS;
  const end = (sc = score) => { story.shiftDone(sc.earned, sc.c); setScore(sc); setPhase('end'); haptic.win(); };

  const next = (sc: typeof score, wait: number, pick: { i: number; ok: boolean }) => {
    setFlash(pick);
    setScore(sc);
    window.setTimeout(() => {
      setFlash(null);
      if (round + 1 >= ROUNDS) end(sc); else { setRound(round + 1); setRoundAt(Date.now()); }
    }, wait);
  };

  // the turn-signal: a click every half second, high and low by turns
  const half = Math.ceil(left / 500);
  useEffect(() => { if (phase === 'play' && !flash && left > 0) relayClick(half % 2 === 0); }, [half]); // eslint-disable-line react-hooks/exhaustive-deps

  // time is up: the customer leaves, −1 £
  useEffect(() => {
    if (phase !== 'play' || flash || !order) return;
    const t = setTimeout(() => {
      haptic.wrong();
      next({ c: score.c, missed: score.missed + 1, combo: 0, earned: score.earned - 1 }, 1100, { i: -1, ok: false });
    }, Math.max(0, CLIENT_MS - (Date.now() - roundAt)));
    return () => clearTimeout(t);
  }, [phase, flash, order, roundAt, score]); // eslint-disable-line react-hooks/exhaustive-deps

  const answer = (i: number) => {
    if (flash || !order) return;
    const ok = order.opts[i] === order.answer;
    const combo = ok ? score.combo + 1 : 0;
    const pay = ok ? order.pay + (combo > 0 && combo % 3 === 0 ? 1 : 0) : 0;
    if (ok) haptic.right(); else haptic.wrong();
    next({ c: score.c + (ok ? 1 : 0), missed: score.missed, combo, earned: score.earned + pay }, ok ? 450 : 1100, { i, ok });
  };

  const secs = Math.ceil(left / 1000);
  const timedOut = flash?.i === -1;

  return (
    <Page name="story" exactBack back="/story">
      <main className="st-job">
        <div className="wt-header">
          <div className="wt-back" role="button" onClick={() => navigate('/story')}><IconBack /> <span>{tx(UI.title)}</span></div>
          <div className="wt-pill st-money">£ {s.money}</div>
        </div>
        <div className="st-job-head"><span className="st-ico-big">🥙</span><h1>{tx(UI.job)}</h1></div>
        <div className="st-job-level">{tx(UI.jobLevel, { n: chapter })}</div>

        {phase === 'intro' && (
          <div className="wt-card st-job-intro">
            <div className="st-msg"><Face who="ash" /><div className="st-bubble"><div className="st-who">{tx(WHO.ash.name)}</div>{tx(level === 1 ? UI.shiftIntro : UI.shiftIntroHard)}</div></div>
            <ZinaSays text={ZINA.jobIntro} />
            <div className="st-job-pay">
              £ {clientPay(s) + payBonus(level)} / 1 · 🔥 3 = +1 £<br />⏱ {CLIENT_MS / 1000} {tx(UI.sec)} · {tx(UI.tooSlow)}
            </div>
            <button className="wt-btn green big block" onClick={begin}>{tx(UI.shiftStart)}</button>
          </div>
        )}

        {phase === 'play' && order && (
          <>
            <div className={`st-job-bar${secs <= 3 ? ' hurry' : ''}`}><i style={{ width: `${(left / CLIENT_MS) * 100}%` }} /></div>
            <div className="st-job-meta">
              <span>{round + 1}/{ROUNDS}</span>
              <span className={`st-job-secs${secs <= 3 ? ' hurry' : ''}`}>⏱ {secs}</span>
              <span>{score.earned < 0 ? '−' : '+'}£{Math.abs(score.earned)}</span>
              {score.combo >= 2 && <span className="st-combo">🔥{score.combo}</span>}
            </div>
            <div className={`st-customer${timedOut ? ' gone' : ''}`} key={round}>
              <div className="st-cust-face">{order.who}</div>
              <div className={`st-cust-bubble${level >= 3 ? ' long' : ''}`}><span>{order.en}</span><Speaker text={order.en} voice={voiceOfFace(order.who)} /></div>
            </div>
            {timedOut && <div className="st-tip bad">{tx(UI.leftAngry)}</div>}
            <div className={`st-opts${level <= 2 ? ' grid' : ''}`}>
              {order.opts.map((o, i) => (
                <button key={i} className={`st-opt${flash?.i === i ? (flash.ok ? ' ok' : ' bad') : ''}${flash && !flash.ok && o === order.answer ? ' ok' : ''}`} onClick={() => answer(i)}>{o}</button>
              ))}
            </div>
            {score.combo > 0 && score.combo % 3 === 0 && flash?.ok && <div className="st-tip">{tx(UI.tip)}</div>}
          </>
        )}

        {phase === 'end' && (
          <div className="wt-card st-job-end">
            <div className="st-done-title">{tx(UI.shiftOver)}</div>
            <div className="st-job-res">{tx(UI.shiftRes, { c: score.c, n: ROUNDS })}{score.missed > 0 && <> · {tx(UI.missed, { n: score.missed })}</>}</div>
            <div className="st-job-earn"><small>{tx(UI.earned)}</small><b>{score.earned < 0 ? '−' : '+'}{Math.abs(score.earned)} £</b></div>
            <ZinaSays text={score.c >= 7 ? ZINA.jobGreat : score.c >= 4 ? ZINA.jobOk : ZINA.jobBad} mood={score.c < 4 ? 'angry' : undefined} />
            <button className="wt-btn green big block" onClick={begin}>{tx(UI.again)}</button>
            <button className="wt-btn ghost block" onClick={() => navigate('/story')}>{tx(UI.toHub)}</button>
          </div>
        )}
      </main>
    </Page>
  );
}

/* ── my grandson: everything about the hero in one place ──── */

const UP_ICON: Record<string, string> = { phrasebook: '📖', stall: '🫖', thermos: '☕' };

function Me() {
  const s = useStory();
  const tx = useTx();
  const navigate = useNavigate();
  const now = useNow();
  const got = stallEarned(s, now);
  const [said, setSaid] = useState<L | null>(null);
  const [resetArm, setResetArm] = useState(false);
  const has = (id: string) => s.done.includes(id);
  const upsOpen = has('c1e7');
  const shopOpen = has('c1e6');
  const stats: { ico: string; v: string | number; label: L; pct?: number; c: string }[] = [
    { ico: '£', v: s.money, label: UI.money, c: 'green' },
    { ico: '❤', v: s.health, label: UI.health, pct: s.health, c: 'red' },
    { ico: '🍗', v: s.food, label: UI.food, pct: s.food, c: 'orange' },
    { ico: '👵', v: `${s.sus}%`, label: UI.sus, pct: s.sus, c: 'pink' },
  ];
  return (
    <Page name="story" exactBack back="/story">
      <main className="st-me">
        <div className="wt-header">
          <div className="wt-back" role="button" onClick={() => navigate('/story')}><IconBack /> <span>{tx(currentChapter(s.done).title)}</span></div>
        </div>

        <section className="st-me-head">
          <Face who="me" size={60} />
          <div>
            <div className="st-kicker">{tx(UI.me)}</div>
            <h1>{s.name || tx(r('Внучок', 'Онучок'))}</h1>
            <div className="st-row-sub">{tx(UI.meWhere)}</div>
          </div>
        </section>

        <ZinaSays text={said ?? zinaMood(s, UI.meZina).text} />

        <div className="st-stats">
          {stats.map((i) => (
            <div key={i.ico} className={`st-stat c-${i.c}${i.pct !== undefined && i.c !== 'pink' && i.pct <= 20 ? ' low' : ''}`}>
              <div className="st-stat-top"><span className="st-stat-ico">{i.ico}</span><b>{i.v}</b></div>
              <div className="st-stat-lbl">{tx(i.label)}</div>
              {i.pct !== undefined && <div className="st-mini"><i style={{ width: `${Math.max(0, Math.min(100, i.pct))}%` }} /></div>}
            </div>
          ))}
        </div>

        <div className={`wt-card st-goal bank${s.flags.includes('dream') ? '' : ' locked'}`}>
          <div className="st-goal-lbl">🫙 {tx(UI.bank)}</div>
          <div className="wt-progress"><i style={{ width: `${Math.min(100, (s.bank / TICKET_PRICE) * 100)}%` }} /></div>
          <div className="st-goal-row">
            <div className="st-goal-num">{s.bank} / {TICKET_PRICE} £</div>
            {s.flags.includes('dream') && (
              <button className="wt-btn sm ghost" disabled={s.money < 10} onClick={() => { story.toBank(10); haptic.success(); setSaid(ZINA.bank); }}>{tx(UI.toBank)}</button>
            )}
          </div>
        </div>

        {shopOpen && (
          <div className="st-row-pair">
            <button className="wt-card st-small" disabled={s.money < KEBAB || s.food >= 100} onClick={() => { if (story.eat(KEBAB)) { haptic.success(); setSaid(ZINA.eat); } }}>
              <span>🥙</span><b>{tx(UI.eat)}</b><small>{tx(UI.eatDesc, { n: mealFood(s) })} · {KEBAB} £</small>
            </button>
            {s.money >= HOSTEL || s.health > 30 ? (
              <button className="wt-card st-small" disabled={s.money < HOSTEL || s.health >= 100} onClick={() => { if (story.rest(HOSTEL)) haptic.success(); }}>
                <span>🛏️</span><b>{tx(UI.hostel)}</b><small>{tx(UI.hostelDesc)} · {HOSTEL} £</small>
              </button>
            ) : (
              <button className="wt-card st-small" onClick={() => { story.apply({ health: 50 - s.health, sus: 10 }); haptic.tap(); }}>
                <span>🌙</span><b>{tx(UI.bench)}</b><small>{tx(UI.benchDesc)}</small>
              </button>
            )}
          </div>
        )}

        <h2 className="wt-section-title">{tx(UI.ups)}</h2>
        {!upsOpen && <div className="wt-card st-locked-note"><IconLock /> {tx(UI.upsLocked)}</div>}
        {upsOpen && s.up.stall > 0 && (
          <div className="wt-card st-stall">
            <span className="st-ico-big">🫖</span>
            <div><div className="st-row-title">{tx(UI.stall)}</div><div className="st-row-sub">+{got} £ · {stallRate(s)} £/h</div></div>
            <button className="wt-btn green sm" disabled={got <= 0} onClick={() => { story.collectStall(); haptic.success(); }}>{tx(UI.collect)}</button>
          </div>
        )}
        {upsOpen && (
          <div className="st-up-list">
            {UPGRADES.map((u) => {
              const lvl = s.up[u.id];
              const maxed = lvl >= u.max;
              const price = upgradePrice(u, lvl);
              return (
                <div key={u.id} className="wt-card st-up">
                  <span className="st-ico-big">{UP_ICON[u.id]}</span>
                  <div className="st-row-main">
                    <div className="st-row-title">{tx(u.title)}</div>
                    <div className="st-row-sub">{tx(u.desc)}</div>
                    <div className="st-pips">{Array.from({ length: u.max }, (_, i) => <i key={i} className={i < lvl ? 'on' : ''} />)}</div>
                  </div>
                  <button className="wt-btn green sm st-buy" disabled={maxed || s.money < price} onClick={() => { if (story.buy(u.id, price)) { haptic.success(); setSaid(ZINA[`buy_${u.id}`]); } }}>
                    {maxed ? tx(UI.max) : `${price} £`}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <button className="st-reset" onClick={() => { if (resetArm) { void story.reset().catch(() => toast(tx(UI.netErr), 'error')); setResetArm(false); navigate('/story'); } else setResetArm(true); }}>
          {resetArm ? tx(UI.resetSure) : tx(UI.reset)}
        </button>
      </main>
    </Page>
  );
}

/* ── chapter finished ─────────────────────────────────────── */

function Complete() {
  const tx = useTx();
  const navigate = useNavigate();
  const s = useStory();
  const finished = CHAPTERS.filter((c) => c.episodes.every((e) => s.done.includes(e.id)));
  const CH = finished[finished.length - 1] ?? CHAPTERS[0];
  const next = CHAPTERS[CHAPTERS.indexOf(CH) + 1];
  const zina = CH.zinaEnd ?? (s.flags.includes('smart') ? ZINA.chapterSmart : ZINA.chapterScammed);
  useEffect(() => { feedback('gift'); }, []);
  return (
    <Page name="story" exactBack back="/story" className="st-complete-page">
      <main className="st-complete">
        <div className="st-confetti" aria-hidden>{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</div>
        <div className="st-complete-badge">✓</div>
        <div className="st-kicker">{tx(UI.chapter, { n: CH.n })}</div>
        <h1>{tx(UI.chapterComplete)}</h1>
        <div className="st-complete-title">«{tx(CH.title)}»</div>
        <img className="st-complete-zina" src={`${IMG}zina.webp`} alt="" />
        <ZinaSays text={zina} />
        {next ? (
          <>
            <div className="wt-card st-chapter-next">
              <div className="st-kicker">{tx(UI.nextChapter)}</div>
              <div className="st-chapter-next-title">{tx(next.title)}</div>
              <div className="st-row-sub">{tx(next.goal)}</div>
            </div>
            <button className="wt-btn green big block" onClick={() => navigate('/story')}>{tx(UI.startChapter, { n: next.n })}</button>
            <button className="wt-btn ghost block" onClick={() => navigate('/')}>{tx(UI.home)}</button>
          </>
        ) : (
          <>
            <div className="wt-card st-chapter-next">
              <div className="st-kicker">{tx(UI.nextChapter)}</div>
              <div className="st-chapter-next-title">{tx(NEXT_TEASER.title)}</div>
              <div className="st-row-sub">{tx(NEXT_TEASER.goal)} · {tx(UI.soon)}</div>
            </div>
            <button className="wt-btn green big block" onClick={() => navigate('/')}>{tx(UI.home)}</button>
            <button className="wt-btn ghost block" onClick={() => navigate('/story')}>{tx(UI.toChapter)}</button>
          </>
        )}
      </main>
    </Page>
  );
}

export default function StoryApp() {
  return (
    <Routes>
      <Route index element={<Hub />} />
      <Route path="ep/:id" element={<PlayerRoute />} />
      <Route path="job" element={<JobRoute />} />
      <Route path="expiry" element={<ExpiryRoute />} />
      <Route path="me" element={<Me />} />
      <Route path="complete" element={<Complete />} />
      <Route path="up" element={<Navigate to="/story/me" replace />} />
    </Routes>
  );
}
