import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { useI18n } from '../lib/i18n';
import { usePlayer } from '../lib/game';
import { haptic } from '../lib/telegram';

const MODES = [
  { id: 'find', path: '/game/find', req: 1, icon: '🧩', key: 'mode_find', title: 'НАЙДИ ПАРУ', desc: 'Соединяй слова и их переводы', badge: null },
  { id: 'true', path: '/game/tf', req: 5, icon: '⚖️', key: 'mode_true', title: 'ПРАВДА ИЛИ ЛОЖЬ', desc: 'Определи верный ли перевод', badge: null },
  { id: 'rush', path: '/game/rush', req: 10, icon: '⚡', key: 'mode_speed', title: 'SPEED RUSH', desc: 'Угадай как можно больше слов за 60 секунд', badge: null },
  { id: 'brain', path: '/game/brain', req: 15, icon: '🧠', key: 'mode_brain', title: 'BRAIN CLICKER', desc: 'Кликай и сражайся с боссами', badge: null },
  { id: 'tower', path: '/game/tower', req: 20, icon: '🏢', key: 'mode_tower', title: 'NEON STACKER', desc: 'Строй башню из слов и лови баланс', badge: null },
  { id: 'ninja', path: '/game/ninja', req: 25, icon: '⚔️', key: 'mode_ninja', title: 'NEON NINJA', desc: 'Разрезай правильные переводы на лету.', badge: 'EPIC' },
  { id: 'echo', path: '/game/echo', req: 25, icon: '🔊', key: 'mode_echo', title: 'NEON ECHO', desc: 'Слушай произношение и находи слова.', badge: 'NEW' },
] as const;

export default function Mode() {
  const { t, languages } = useI18n();
  const navigate = useNavigate();
  const { data: player } = usePlayer();
  const level = player?.level ?? 1;
  const target = languages.find((l) => l.code === player?.target_lang);
  let firstLocked = true;

  return (
    <Page name="mode" tab="play">
      <main id="main-content" className="ready">
        <div className="brand-header">
          <h1 className="brand-logo">{t('mode_header', 'РЕЖИМЫ ИГРЫ')}</h1>
        </div>

        {target && (
          <button className="wt-lang-chip" onClick={() => navigate('/settings')}>
            <span>{target.flag}</span> {t('learning_now', 'УЧУ')}: <b>{target.native_name}</b> ›
          </button>
        )}

        <div className="mode-container">
          {MODES.map((m) => {
            const locked = level < m.req;
            let lockMsg = '';
            if (locked) {
              lockMsg = firstLocked
                ? t('mode_locked_lvl', 'НУЖЕН {lvl} УРОВЕНЬ', { lvl: m.req })
                : t('mode_locked_prev', 'СНАЧАЛА ОТКРОЙ ПРЕДЫДУЩУЮ');
              firstLocked = false;
            }
            return (
              <div
                key={m.id}
                className={`mode-card${locked ? ' locked' : ''}`}
                onClick={locked ? undefined : () => { haptic.tap(); navigate(m.path); }}
              >
                {m.badge === 'NEW' && <span className="badge new">{t('badge_new', 'NEW')}</span>}
                {m.badge === 'EPIC' && <span className="badge epic">NEW ⚡ x2 EXP</span>}
                {locked && (
                  <div className="lock-overlay">
                    <div className="lock-icon">🔒</div>
                    <div className="lock-text">{lockMsg}</div>
                  </div>
                )}
                <div className="mode-icon-wrapper"><span className="mode-icon">{m.icon}</span></div>
                <div className="mode-info">
                  <div className="mode-title">{t(`${m.key}_title`, m.title)}</div>
                  <div className="mode-desc">{t(`${m.key}_desc`, m.desc)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </Page>
  );
}
