// Shared look and rules for every mini-game (Orest, 2026-12-10): a loading screen with Zina's tip and a progress bar,
// 3 lives in every game, a «no lives left» screen, and one header / card / answer style (gamekit.css).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { IconBack } from '../components/Icons';
import { Ico } from '../components/Ico';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { RewardChips } from '../components/RewardFx';

type L = { ru: string; uk: string };
const r = (ru: string, uk: string): L => ({ ru, uk });
export function useL() {
  const { lang } = useI18n();
  return (x: L) => (lang === 'uk' ? x.uk : x.ru);
}

export const LIVES = 3;
const IMG = `${import.meta.env.BASE_URL}`;

export type GameId = 'find' | 'true' | 'rush' | 'tower' | 'ninja' | 'echo' | 'review';

/** Title, colour, picture and the tip Zina gives on the loading screen. */
export const GAMES: Record<GameId, { title: L; color: string; emoji: string; tip: L; goal: L }> = {
  find: {
    title: r('Найди пару', 'Знайди пару'), color: 'green', emoji: '🧩',
    tip: r('Нажми слово слева, потом его перевод справа. Собери все пары!', 'Натисни слово ліворуч, потім його переклад праворуч. Збери всі пари!'),
    goal: r('5 пар — и уровень пройден', '5 пар — і рівень пройдено'),
  },
  true: {
    title: r('Правда или ложь', 'Правда чи брехня'), color: 'blue', emoji: '⚖️',
    tip: r('Смотри на слово и перевод. Верно — жми «Правда», нет — «Ложь».', 'Дивись на слово й переклад. Правильно — тисни «Правда», ні — «Брехня».'),
    goal: r('5 ответов — и уровень пройден', '5 відповідей — і рівень пройдено'),
  },
  rush: {
    title: r('Speed Rush', 'Speed Rush'), color: 'orange', emoji: '⚡',
    tip: r('60 секунд! Выбирай перевод как можно быстрее. Без ошибок подряд — комбо и больше очков.', '60 секунд! Обирай переклад якнайшвидше. Без помилок поспіль — комбо й більше очок.'),
    goal: r('Набери 400 очков за 60 секунд', 'Набери 400 очок за 60 секунд'),
  },
  tower: {
    title: r('Башня слов', 'Вежа слів'), color: 'primary', emoji: '🏗️',
    tip: r('Нажимай, когда блок точно над башней. Промахнулся мимо башни — минус жизнь.', 'Натискай, коли блок точно над вежею. Схибив повз вежу — мінус життя.'),
    goal: r('Построй башню в 15 этажей', 'Збудуй вежу на 15 поверхів'),
  },
  ninja: {
    title: r('Ниндзя слов', 'Ніндзя слів'), color: 'red', emoji: '⚔️',
    tip: r('Проведи пальцем по слову с правильным переводом. Не режь чужие слова и не пропускай нужное!', 'Проведи пальцем по слову з правильним перекладом. Не ріж чужі слова й не пропускай потрібне!'),
    goal: r('Разрежь 15 правильных слов', 'Розріж 15 правильних слів'),
  },
  echo: {
    title: r('Эхо', 'Луна'), color: 'teal', emoji: '🔊',
    tip: r('Слушай слово и выбери, какое прозвучало. Нажми на динамик, чтобы послушать ещё раз.', 'Слухай слово й обери, яке прозвучало. Натисни на динамік, щоб послухати ще раз.'),
    goal: r('5 слов — и уровень пройден', '5 слів — і рівень пройдено'),
  },
  review: {
    title: r('Работа над ошибками', 'Робота над помилками'), color: 'yellow', emoji: '🔁',
    tip: r('Здесь слова, в которых ты ошибался. Ответь правильно — и слово закрепится.', 'Тут слова, у яких ти помилявся. Відповідай правильно — і слово закріпиться.'),
    goal: r('Исправь все ошибки', 'Виправ усі помилки'),
  },
};

const T = {
  loading: r('Загружаем игру…', 'Завантажуємо гру…'),
  ready: r('Готово!', 'Готово!'),
  go: r('Погнали!', 'Погнали!'),
  lives: r('3 жизни: потерял все — попытка сгорает без награды', '3 життя: втратив усі — спроба згорає без нагороди'),
  zina: r('Баба Зина советует', 'Баба Зіна радить'),
  overTitle: r('Жизни закончились!', 'Життя закінчилися!'),
  overText: r('Награды в этот раз нет. Ничего, внучек, с первого раза никто не умеет — давай ещё разок!', 'Нагороди цього разу немає. Нічого, онучку, з першого разу ніхто не вміє — давай ще разок!'),
  again: r('Ещё раз', 'Ще раз'),
  toLessons: r('К урокам', 'До уроків'),
  noWords: r('Слова для этого уровня скоро появятся!', 'Слова для цього рівня скоро з’являться!'),
};
export const KIT_TEXT = T;

/** Game art: public/games/<id>.webp once drawn; until then a big emoji. */
export function GameArt({ id, size = 120 }: { id: GameId; size?: number }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="gk-art" style={{ width: size, height: size, fontSize: size * 0.55 }}>
      {broken ? GAMES[id].emoji : <img src={`${IMG}games/${id}.webp`} alt="" onError={() => setBroken(true)} />}
    </span>
  );
}

/**
 * The page of a game: tinted background in the game's colour, a header with Back, title and lives.
 * `right` replaces the lives (for example a score).
 */
export function GamePage({ id, lives, right, children, className }: {
  id: GameId; lives?: number; right?: ReactNode; children: ReactNode; className?: string;
}) {
  const tx = useL();
  const navigate = useNavigate();
  const g = GAMES[id];
  return (
    <Page name="game" back="/play" className={`gk-page gk-${id}${className ? ` ${className}` : ''}`}>
      <div className="gk-bg" style={{ '--gc': `var(--${g.color})` } as CSSProperties} />
      <header className="gk-top">
        <button className="gk-back" onClick={() => navigate('/play')} aria-label="back"><IconBack /></button>
        <div className="gk-title">{tx(g.title)}</div>
        {right ?? (lives !== undefined ? <Lives n={lives} /> : <span className="gk-top-gap" />)}
      </header>
      <main className="gk-main" style={{ '--gc': `var(--${g.color})` } as CSSProperties}>{children}</main>
    </Page>
  );
}

/** Three hearts; the one just lost cracks and falls. */
export function Lives({ n, max = LIVES }: { n: number; max?: number }) {
  const prev = useRef(n);
  const [lost, setLost] = useState<number | null>(null);
  useEffect(() => {
    if (n < prev.current) { setLost(n); const id = window.setTimeout(() => setLost(null), 700); prev.current = n; return () => clearTimeout(id); }
    prev.current = n;
  }, [n]);
  return (
    <div className="gk-lives" aria-label={`${n}/${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={`gk-heart${i >= n ? ' off' : ''}${lost === i ? ' crack' : ''}`}><Ico name={i >= n ? 'heartbroken' : 'heart'} /></span>
      ))}
    </div>
  );
}

/** Lives counter for a game: `hit()` takes one and says whether that was the last. */
export function useLives() {
  const [lives, setLives] = useState(LIVES);
  const ref = useRef(LIVES);
  return {
    lives,
    hit() { ref.current = Math.max(0, ref.current - 1); setLives(ref.current); return ref.current === 0; },
    reset() { ref.current = LIVES; setLives(LIVES); },
  };
}

/** A thin progress bar with a label on the left and a counter on the right. */
export function GameProgress({ label, value, max, extra }: { label: ReactNode; value: number; max: number; extra?: ReactNode }) {
  return (
    <div className="gk-prog">
      <div className="gk-prog-row"><span className="gk-pill">{label}</span>{extra}<b>{value}/{max}</b></div>
      <div className="gk-bar"><i style={{ width: `${max ? Math.min(100, (value / max) * 100) : 0}%` }} /></div>
    </div>
  );
}

/**
 * The «game is loading» screen shown before every game: art, title, Zina's tip, a progress bar.
 * The bar runs ~1.5 s and waits for `ready` (words loaded); then «Погнали!» starts the game.
 */
export function GameLoader({ id, ready, error, onStart, children }: {
  id: GameId; ready: boolean; error?: ReactNode; onStart: () => void; children?: ReactNode;
}) {
  const tx = useL();
  const g = GAMES[id];
  const [p, setP] = useState(0);
  useEffect(() => {
    const t0 = Date.now();
    const tick = window.setInterval(() => {
      const k = Math.min(1, (Date.now() - t0) / 1500);
      const eased = 1 - Math.pow(1 - k, 2);
      setP(Math.round(eased * (ready ? 100 : 90)));
    }, 40);
    return () => clearInterval(tick);
  }, [ready]);
  const done = p >= 100 && ready;
  return (
    <div className="gk-loader" style={{ '--gc': `var(--${g.color})` } as CSSProperties}>
      <div className="gk-loader-glow" />
      <GameArt id={id} size={132} />
      <h1 className="gk-loader-title">{tx(g.title)}</h1>
      <div className="gk-loader-goal">{tx(g.goal)}</div>
      <div className="gk-tip">
        <img src={`${IMG}story/zina-face.webp`} alt="" />
        <div><small>{tx(T.zina)}</small>{tx(g.tip)}</div>
      </div>
      <div className="gk-loader-lives"><Lives n={LIVES} /><span>{tx(T.lives)}</span></div>
      {children}
      {error ?? (
        done ? (
          <button className="gk-btn big" data-vibe onClick={() => { haptic.tap(); onStart(); }}>{tx(T.go)}</button>
        ) : (
          <div className="gk-load">
            <div className="gk-load-bar"><i style={{ width: `${p}%` }} /></div>
            <span>{p < 100 ? tx(T.loading) : tx(T.ready)} {p}%</span>
          </div>
        )
      )}
    </div>
  );
}

/** «No lives left»: Zina cheers the player up; retry or leave. */
export function GameOver({ show, onRetry, children }: { show: boolean; onRetry: () => void; children?: ReactNode }) {
  const tx = useL();
  const navigate = useNavigate();
  return (
    <div className={`gk-overlay${show ? ' show' : ''}`}>
      <div className="gk-modal">
        <img className="gk-modal-zina" src={`${IMG}story/zina-sly.webp`} alt="" />
        <div className="gk-modal-hearts"><Lives n={0} /></div>
        <h2>{tx(T.overTitle)}</h2>
        <p>{tx(T.overText)}</p>
        {children}
        <button className="gk-btn" data-vibe onClick={onRetry}>{tx(T.again)}</button>
        <button className="gk-btn ghost" onClick={() => navigate('/play')}>{tx(T.toLessons)}</button>
      </div>
    </div>
  );
}

/** A result window (level passed, round over…). */
export function GameResult({ show, title, emoji, children, actions }: {
  show: boolean; title: ReactNode; emoji?: ReactNode; children?: ReactNode; actions: ReactNode;
}) {
  return (
    <div className={`gk-overlay${show ? ' show' : ''}`}>
      <div className="gk-modal">
        {emoji && <div className="gk-modal-emoji">{emoji}</div>}
        <h2>{title}</h2>
        {children}
        <RewardChips show={show} />
        {actions}
      </div>
    </div>
  );
}
