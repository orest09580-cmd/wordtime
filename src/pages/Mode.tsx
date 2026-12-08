import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { IconLock } from '../components/Icons';
import { useI18n } from '../lib/i18n';
import { usePlayer, useProgress, type Mode as ProgressMode, type Player } from '../lib/game';
import { haptic } from '../lib/telegram';
import { cap } from '../lib/format';

export interface GameMode {
  id: string; path: string; req: number; /** Story episodes that open it (levels are gone; `req` keeps old players' access). */ ep: number; icon: string; key: string; title: string; desc: string;
  color: string; progress?: ProgressMode; badge?: 'NEW' | 'X2';
}

export const MODES: GameMode[] = [
  { id: 'find', path: '/game/find', req: 1, ep: 0, icon: '🧩', key: 'mode_find', title: 'Найди пару', desc: 'Соединяй слова и их переводы', color: 'green', progress: 'pairs' },
  { id: 'review', path: '/game/review', req: 1, ep: 0, icon: '🔁', key: 'mode_review', title: 'Работа над ошибками', desc: 'Повтори слова, в которых ошибся', color: 'yellow', badge: 'NEW' },
  { id: 'true', path: '/game/tf', req: 5, ep: 2, icon: '⚖️', key: 'mode_true', title: 'Правда или ложь', desc: 'Определи, верный ли перевод', color: 'blue', progress: 'tf' },
  { id: 'rush', path: '/game/rush', req: 10, ep: 3, icon: '⚡', key: 'mode_speed', title: 'Speed Rush', desc: 'Угадай как можно больше слов за 60 секунд', color: 'orange', progress: 'rush' },
  { id: 'brain', path: '/game/brain', req: 15, ep: 4, icon: '🧠', key: 'mode_brain', title: 'Brain Clicker', desc: 'Кликай и сражайся с боссами', color: 'pink', progress: 'brain' },
  { id: 'tower', path: '/game/tower', req: 20, ep: 5, icon: '🏗️', key: 'mode_tower', title: 'Башня слов', desc: 'Строй башню из слов и лови баланс', color: 'primary', progress: 'tower' },
  { id: 'ninja', path: '/game/ninja', req: 25, ep: 6, icon: '⚔️', key: 'mode_ninja', title: 'Ниндзя слов', desc: 'Разрезай правильные переводы на лету', color: 'red', progress: 'ninja', badge: 'X2' },
  { id: 'echo', path: '/game/echo', req: 25, ep: 6, icon: '🔊', key: 'mode_echo', title: 'Эхо', desc: 'Слушай произношение и находи слова', color: 'teal', progress: 'echo', badge: 'NEW' },
];

const LAST_KEY = 'wt_last_mode';

/** The game the big Play button starts: the last one played if it is still open, otherwise the newest unlocked. */
export const modeOpen = (m: GameMode, p?: Pick<Player, 'level' | 'story_eps'>) => (p?.story_eps ?? 0) >= m.ep || (p?.level ?? 1) >= m.req;

export function recommendedMode(p?: Pick<Player, 'level' | 'story_eps'>): GameMode {
  const last = MODES.find((m) => m.id === localStorage.getItem(LAST_KEY));
  if (last && modeOpen(last, p)) return last;
  return MODES[0];
}

export function useStartMode() {
  const navigate = useNavigate();
  return (m: GameMode) => {
    haptic.tap();
    localStorage.setItem(LAST_KEY, m.id);
    navigate(m.path);
  };
}

/** Grid of game tiles; locked games show the story episode they open after. */
export function ModeGrid({ layout = 'grid' }: { layout?: 'grid' | 'list' }) {
  const { t } = useI18n();
  const { data: player } = usePlayer();
  const progress = useProgress();
  const start = useStartMode();
  return (
    <div className={`mode-${layout}`}>
      {MODES.map((m) => {
        const locked = !modeOpen(m, player);
        const lvl = progress.data?.find((p) => p.mode === m.progress)?.level;
        return (
          <button
            key={m.id}
            className={`mode-tile${locked ? ' locked' : ''}`}
            style={{ '--c': `var(--${m.color})`, '--cs': `var(--${m.color}-soft)`, '--cd': `var(--${m.color}-d)` } as React.CSSProperties}
            disabled={locked}
            onClick={() => start(m)}
          >
            {!locked && m.badge === 'NEW' && <span className="wt-badge green mode-badge">{t('badge_new', 'NEW')}</span>}
            {!locked && m.badge === 'X2' && <span className="wt-badge pink mode-badge">x2 EXP</span>}
            <span className="mode-ico">{locked ? <IconLock /> : m.icon}</span>
            <span className="mode-text">
              <span className="mode-title">{cap(t(`${m.key}_title`, m.title))}</span>
              {layout === 'list' && <span className="mode-desc">{t(`${m.key}_desc`, m.desc)}</span>}
              <span className="mode-meta">
                {locked ? t('mode_from_ep', 'Откроется после эпизода {n}', { n: m.ep }) : lvl ? t('mode_your_lvl', 'Уровень {lvl}', { lvl }) : t('mode_start', 'Начать')}
              </span>
            </span>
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

  return (
    <Page name="mode" tab="play" back="/">
      <main>
        <div className="wt-header">
          <h1>{t('mode_header_v2', 'Все игры')}</h1>
          {target && (
            <button className="wt-lang-chip" onClick={() => navigate('/settings')}>
              <span>{target.flag}</span> <b>{target.native_name}</b>
            </button>
          )}
        </div>
        <ModeGrid layout="list" />
      </main>
    </Page>
  );
}
