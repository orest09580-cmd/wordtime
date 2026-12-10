import { Navigate, useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { IconLock } from '../components/Icons';
import { Ico } from '../components/Ico';
import { useI18n } from '../lib/i18n';
import { usePlayer, useProgress, type Mode as ProgressMode, type Player } from '../lib/game';
import { haptic } from '../lib/telegram';
import { cap } from '../lib/format';
import { chapterStart } from '../story/progress';

export interface GameMode {
  id: string; path: string; /** Story chapter that opens it: one new game per chapter. */ ch: number; icon: string; key: string; title: string; desc: string;
  color: string; progress?: ProgressMode; badge?: 'NEW' | 'X2';
}

export const MODES: GameMode[] = [
  { id: 'find', path: '/game/find', ch: 1, icon: '🧩', key: 'mode_find', title: 'Найди пару', desc: 'Соединяй слова и их переводы', color: 'green', progress: 'pairs' },
  { id: 'true', path: '/game/tf', ch: 2, icon: '⚖️', key: 'mode_true', title: 'Правда или ложь', desc: 'Определи, верный ли перевод', color: 'blue', progress: 'tf' },
  { id: 'rush', path: '/game/rush', ch: 3, icon: '⚡', key: 'mode_speed', title: 'Speed Rush', desc: 'Угадай как можно больше слов за 60 секунд', color: 'orange', progress: 'rush' },
  { id: 'tower', path: '/game/tower', ch: 4, icon: '🏗️', key: 'mode_tower', title: 'Башня слов', desc: 'Строй башню из слов и лови баланс', color: 'primary', progress: 'tower' },
  { id: 'ninja', path: '/game/ninja', ch: 5, icon: '⚔️', key: 'mode_ninja', title: 'Ниндзя слов', desc: 'Разрезай правильные переводы на лету', color: 'red', progress: 'ninja' },
  { id: 'echo', path: '/game/echo', ch: 6, icon: '🔊', key: 'mode_echo', title: 'Эхо', desc: 'Слушай произношение и находи слова', color: 'teal', progress: 'echo' },
  { id: 'review', path: '/game/review', ch: 7, icon: '🔁', key: 'mode_review', title: 'Работа над ошибками', desc: 'Повтори слова, в которых ошибся', color: 'yellow' },
];

/** The game's 3D picture (public/games/<id>.webp, drawn in ChatGPT, 2026-12-10). */
export function GameIcon({ id, size = '1em' }: { id: string; size?: number | string }) {
  return <img className="wt-game-ico" src={`${import.meta.env.BASE_URL}games/${id}.webp`} alt="" style={{ width: size, height: size }} draggable={false} />;
}

const LAST_KEY = 'wt_last_mode';

/** A game opens once the player reaches its chapter (finished every episode of the chapters before it). */
export const modeOpen = (m: GameMode, p?: Pick<Player, 'story_eps'>) => (p?.story_eps ?? 0) >= chapterStart(m.ch);

/** The game the new chapter brings: the one to play for the story's episode gates. */
export const chapterGame = (ch: number) => [...MODES].reverse().find((m) => m.ch <= ch) ?? MODES[0];

export function recommendedMode(p?: Pick<Player, 'story_eps'>): GameMode {
  const last = MODES.find((m) => m.id === localStorage.getItem(LAST_KEY));
  if (last && modeOpen(last, p)) return last;
  return MODES[0];
}

/** A game page opened by a direct link while its chapter is still ahead goes back to the game list. */
export function ModeGate({ id, children }: { id: string; children: React.ReactNode }) {
  const { data: player, isLoading } = usePlayer();
  const m = MODES.find((x) => x.id === id);
  if (!m || isLoading) return <>{children}</>;
  return modeOpen(m, player) ? <>{children}</> : <Navigate to="/play" replace />;
}

export function useStartMode() {
  const navigate = useNavigate();
  // No toast here: the lessons banner says what a lesson pays, the reward popup shows it at the end.
  return (m: GameMode) => {
    haptic.tap();
    localStorage.setItem(LAST_KEY, m.id);
    navigate(m.path);
  };
}

/** The lesson list: one card per game; locked games show the chapter that opens them. */
export function ModeGrid() {
  const { t } = useI18n();
  const { data: player } = usePlayer();
  const progress = useProgress();
  const start = useStartMode();
  const open = MODES.filter((m) => modeOpen(m, player));
  const newest = open[open.length - 1];
  return (
    <div className="lsn-list">
      {MODES.map((m, i) => {
        const locked = !modeOpen(m, player);
        const lvl = progress.data?.find((p) => p.mode === m.progress)?.level;
        const fresh = !locked && m === newest && !lvl && open.length > 1;
        return (
          <button
            key={m.id}
            className={`lsn-card${locked ? ' locked' : ''}`}
            style={{ '--c': `var(--${m.color})`, '--cs': `var(--${m.color}-soft)`, '--cd': `var(--${m.color}-d)`, '--ct': `var(--${m.color}-text, var(--${m.color}))`, '--i': i } as React.CSSProperties}
            disabled={locked}
            onClick={() => start(m)}
          >
            <span className="lsn-ico">{locked ? <IconLock /> : <GameIcon id={m.id} size={54} />}</span>
            <span className="lsn-body">
              <span className="lsn-title">
                {cap(t(`${m.key}_title`, m.title))}
                {fresh && <span className="lsn-new">{t('lsn_new', 'новая')}</span>}
              </span>
              <span className="lsn-desc">{t(`${m.key}_desc`, m.desc)}</span>
              <span className="lsn-chips">
                {locked
                  ? <span className="lsn-chip lock">{t('mode_from_ch', 'Откроется в главе {n}', { n: m.ch })}</span>
                  : <span className="lsn-chip">{lvl ? t('mode_your_lvl', 'Уровень {lvl}', { lvl }) : t('mode_start', 'Начать')}</span>}
              </span>
            </span>
            {!locked && <span className="lsn-go" aria-hidden><svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" /></svg></span>}
          </button>
        );
      })}
    </div>
  );
}

export default function Mode() {
  const { t, languages } = useI18n();
  const navigate = useNavigate();
  const { data: player } = usePlayer();
  const target = languages.find((l) => l.code === player?.target_lang);
  const opened = MODES.filter((m) => modeOpen(m, player)).length;

  return (
    <Page name="mode" tab="play">
      <main>
        <div className="wt-header">
          <h1>{t('tab_lessons', 'Уроки')}</h1>
          {target && (
            <button className="wt-lang-chip" onClick={() => navigate('/settings')}>
              <span>{target.flag}</span> <b>{target.native_name}</b>
            </button>
          )}
        </div>

        <div className="lsn-hero">
          <div className="lsn-hero-text">
            <b>{t('lsn_hero_title', 'Учись и зарабатывай')}</b>
            <span>{t('lsn_hero_desc', 'Каждый пройденный урок даёт награды для истории')}</span>
          </div>
          <div className="lsn-hero-rewards">
            <span><i><Ico name="key" /></i>+1</span>
            <span><i><Ico name="power" /></i>+10%</span>
            <span><i><Ico name="time" /></i>TIME</span>
          </div>
          <div className="lsn-hero-count">{t('lsn_open_count', 'Открыто игр: {n} из {m}', { n: opened, m: MODES.length })}</div>
        </div>

        <ModeGrid />
      </main>
    </Page>
  );
}
