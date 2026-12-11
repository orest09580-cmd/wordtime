// A short tour of the home screen with Baba Zina (Orest, 2026-12-11): after the first start (loading → language →
// home) the screen dims, one block at a time lights up and Zina says what it is for. Shown once (`wt_tour_home`),
// can be shown again from Settings («Показать обучение»). Waits until the start screens (onboarding, daily fire,
// gift: `.wt-start`) are gone. Dev: `/?tour=1` shows it again.
import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';

export const TOUR_KEY = 'wt_tour_home';
const IMG = `${import.meta.env.BASE_URL}story/`;

type L = { ru: string; uk: string };
const r = (ru: string, uk: string): L => ({ ru, uk });

const STEPS: { sel: string; title: L; text: L; face?: string }[] = [
  { sel: '.home-story', title: r('Это наша история', 'Це наша історія'),
    text: r('Мой внук сел не в тот самолёт и теперь врёт мне, что всё хорошо. Проходи эпизоды и выручай его по-английски!',
      'Мій онук сів не в той літак і тепер бреше мені, що все добре. Проходь епізоди й виручай його англійською!') },
  { sel: '.home-story-power', title: r('Сила и энергетики', 'Сила й енергетики'),
    text: r('Каждый эпизод стоит силы. Она копится сама, пока тебя нет. Кончилась — выпей энергетик ⚡, это +10%.',
      'Кожен епізод коштує сили. Вона накопичується сама, поки тебе немає. Скінчилась — випий енергетик ⚡, це +10%.') },
  { sel: '.wt-tabbar .wt-tab:nth-child(2)', title: r('Уроки', 'Уроки'),
    text: r('Тут мини-игры со словами. За каждый урок дам ключ 🔑 и энергетик ⚡. Без ключей новые эпизоды не открыть!',
      'Тут міні-ігри зі словами. За кожен урок дам ключ 🔑 і енергетик ⚡. Без ключів нові епізоди не відкрити!') },
  { sel: '.home-zina-links', title: r('Подарки от бабушки', 'Подарунки від бабусі'),
    text: r('Гостинцы каждый день, задания с наградами и посылки. Заходи каждый день, я всё вижу 👀',
      'Гостинці щодня, завдання з нагородами й посилки. Заходь щодня, я все бачу 👀') },
  { sel: '.wt-tabbar .wt-tab:nth-child(3)', title: r('Магазин', 'Магазин'),
    text: r('Тут ящики энергетиков, бусты и щит огонька за TIME. Деньги зря не трать!',
      'Тут ящики енергетиків, бусти й щит вогника за TIME. Гроші дарма не витрачай!') },
  { sel: '.wt-tabbar .wt-tab:nth-child(4)', title: r('Профиль', 'Профіль'), face: 'zina-front-face',
    text: r('Тут твой внук, достижения и настройки. Всё, иди учись! Бабушка проверит 😉',
      'Тут твій онук, досягнення й налаштування. Усе, йди вчись! Бабуся перевірить 😉') },
];

const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private mode */ } };

/** Settings → «Показать обучение»: the tour plays again next time Home opens. */
export function replayTour() { write(TOUR_KEY, null); }

const FORCE = import.meta.env.DEV && /[?&]tour=1/.test(location.search);

export function HomeTour() {
  const { lang } = useI18n();
  const l: keyof L = lang === 'uk' ? 'uk' : 'ru';
  const [step, setStep] = useState<number | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);

  // Start once the start screens are gone and the home blocks are on the screen.
  useEffect(() => {
    if (!FORCE && (read(TOUR_KEY) || !read('wt_onboarded'))) return;
    const id = window.setInterval(() => {
      if (document.querySelector('.wt-start') || !document.querySelector(STEPS[0].sel)) return;
      window.clearInterval(id);
      window.setTimeout(() => setStep(0), 500);
    }, 400);
    return () => window.clearInterval(id);
  }, []);

  const measure = useCallback(() => {
    if (step === null) return;
    const el = document.querySelector(STEPS[step].sel);
    setBox(el ? el.getBoundingClientRect() : null);
  }, [step]);

  useLayoutEffect(() => {
    if (step === null) return;
    const el = document.querySelector(STEPS[step].sel);
    if (el && !el.closest('.wt-tabbar')) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    measure();
    const t1 = window.setTimeout(measure, 350);
    const t2 = window.setTimeout(measure, 700);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, [step, measure]);

  if (step === null) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;
  const finish = () => { write(TOUR_KEY, '1'); setStep(null); };
  const next = () => { haptic.tap(); if (last) finish(); else setStep(step + 1); };

  const pad = 8;
  const vh = window.innerHeight;
  const hole = box && { left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2 };
  // The bubble goes where there is more room: under the block or above it.
  const below = !hole || hole.top + hole.height / 2 < vh / 2;
  const bubbleStyle: React.CSSProperties = hole
    ? below ? { top: Math.min(vh - 240, hole.top + hole.height + 14) } : { bottom: Math.max(16, vh - hole.top + 14) }
    : { top: '35%' };

  return (
    <div className="wt-tour" onClick={next}>
      {hole ? <div className="wt-tour-hole" style={hole} /> : <div className="wt-tour-dim" />}
      <div className="wt-tour-card" style={bubbleStyle} key={step} onClick={(e) => e.stopPropagation()}>
        <img className="wt-tour-zina" src={`${IMG}${s.face ?? 'zina-face'}.webp`} alt="" />
        <div className="wt-tour-body">
          <div className="wt-tour-title">{s.title[l]}</div>
          <div className="wt-tour-text">{s.text[l]}</div>
          <div className="wt-tour-foot">
            <span className="wt-tour-dots">{STEPS.map((_, i) => <i key={i} className={i === step ? 'on' : ''} />)}</span>
            {!last && <button className="wt-tour-skip" onClick={() => { haptic.tap(); finish(); }}>{l === 'uk' ? 'Пропустити' : 'Пропустить'}</button>}
            <button className="wt-tour-next" onClick={next} data-vibe>{last ? (l === 'uk' ? 'Зрозуміло!' : 'Понятно!') : (l === 'uk' ? 'Далі' : 'Дальше')}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
