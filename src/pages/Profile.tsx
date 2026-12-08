import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { IconGear } from '../components/Icons';
import { useI18n } from '../lib/i18n';
import { expToNext, usePlayer } from '../lib/game';
import { cap, fmt } from '../lib/format';
import { haptic } from '../lib/telegram';

const AVATARS: [number, string, string][] = [
  [1, 'cats/1.png', 'Котенок-Новичок'], [10, 'cats/10.png', 'Любопытный Бродяга'], [25, 'cats/25.png', 'Уверенный Кот'],
  [50, 'cats/50.png', 'Деловой Хищник'], [75, 'cats/75.png', 'Босс Района'], [100, 'cats/100.png', 'Теневой Магнат'],
  [125, 'cats/125.png', 'Кошачий Дон'], [150, 'dogs/150.png', 'Верный Пес'], [175, 'dogs/175.png', 'Опытный Охотник'],
  [200, 'dogs/200.png', 'Волк-Одиночка'], [225, 'dogs/225.png', 'Страж Порядка'], [250, 'dogs/250.png', 'Свирепый Вожак'],
  [275, 'dogs/275.png', 'Альфа-Дог'], [300, 'dogs/300.png', 'Гроза Улиц'], [350, 'dogs/350.png', 'Повелитель Стаи'],
  [400, 'dogs/400.png', 'Свободный Человек'],
];
const PET_LEVELS = [10, 25, 50, 75, 100, 125, 150, 175, 200, 225, 250, 275, 300, 350, 400];
const ACHIEVEMENTS: [number, string][] = [
  [1, '🥚'], [10, '🐱'], [25, '😼'], [50, '🐯'], [75, '🦁'], [100, '🎩'], [125, '🕶️'], [150, '🐶'],
  [175, '🦮'], [200, '🐕'], [225, '🛡️'], [250, '⚔️'], [275, '🐾'], [300, '🐺'], [350, '🌠'],
];

/** Streak as shown today: it is already lost if the last game was before yesterday. */
function liveStreak(streak: number, last: string | null) {
  if (!last || !streak) return 0;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const lp = new Date(last); lp.setHours(0, 0, 0, 0);
  return (today.getTime() - lp.getTime()) / 86_400_000 > 1 ? 0 : streak;
}

const streakClass = (s: number) =>
  s >= 60 ? 's-60' : s >= 45 ? 's-45' : s >= 30 ? 's-30' : s >= 14 ? 's-14' : s >= 7 ? 's-7' : s > 0 ? 's-1' : '';

export default function Profile() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data: p } = usePlayer();
  const [levelUp, setLevelUp] = useState<number | null>(null);
  const [poke, setPoke] = useState(false);
  const avatarRef = useRef<HTMLDivElement>(null);

  const level = p?.level ?? 1;

  useEffect(() => {
    if (!p) return;
    const saved = parseInt(localStorage.getItem('wt_last_global_lvl') ?? '', 10);
    if (saved && p.level > saved) { setLevelUp(p.level); haptic.success(); }
    localStorage.setItem('wt_last_global_lvl', String(p.level));
  }, [p]);

  if (!p) return <Page name="profile" tab="profile"><main><div className="wt-empty">…</div></main></Page>;

  const need = expToNext(level);
  const streak = liveStreak(p.streak, p.last_played_date);
  const [, img, avatarFb] = [...AVATARS].reverse().find(([l]) => level >= l) ?? AVATARS[0];
  const avatarKey = `avatar_lvl_${([...AVATARS].reverse().find(([l]) => level >= l) ?? AVATARS[0])[0]}`;
  const nextIdx = PET_LEVELS.findIndex((l) => level < l);
  const nextPet = nextIdx >= 0 ? PET_LEVELS[nextIdx] : null;
  const prevPet = nextIdx > 0 ? PET_LEVELS[nextIdx - 1] : 1;
  const avatarStyle: React.CSSProperties =
    level >= 400 ? { borderColor: 'var(--yellow)', borderWidth: 4 }
      : level >= 150 ? { borderColor: 'var(--orange)', borderWidth: 4 } : {};
  let nextAchFound = false;

  return (
    <Page name="profile" tab="profile">
      <main id="profile-content">
        <div className="wt-header">
          <h1>{t('tab_profile_v2', 'Профиль')}</h1>
          <button className="wt-icon-btn" aria-label={t('tab_settings', 'Настройки')} onClick={() => { haptic.tap(); navigate('/settings'); }}><IconGear /></button>
        </div>
        <div className="profile-header">
          <div className="username">{p.display_name || p.username}</div>
          {p.title && <div className={`wt-title-badge ${p.title.toLowerCase()}`}>{p.title}</div>}
          <div className="badges-row">
            <div className="top-badge level-badge">LVL {level}</div>
            <div className={`top-badge streak-badge ${streakClass(streak)}`}>
              <span className="streak-icon">🔥</span>
              <span className="streak-count">{streak || ''}</span>
            </div>
            <div className="top-badge coin-badge">
              <span style={{ color: 'var(--coin)', fontSize: 14 }}>⏳</span>
              <span>{fmt(p.coins)}</span>
            </div>
            <div className="top-badge spark-badge">
              <span style={{ color: 'var(--blue)', fontSize: 14 }}>🧠</span>
              <span>{fmt(p.sparks)}</span>
            </div>
          </div>
          <div className="exp-container">
            <div className="exp-text">{p.exp} / {need} EXP</div>
            <div className="exp-bar-bg"><div className="exp-bar-fill" style={{ width: `${Math.min(100, (p.exp / need) * 100)}%` }} /></div>
          </div>
        </div>

        <div className="character-showcase">
          <div className="character-bg" />
          <div
            ref={avatarRef}
            className="character-avatar"
            style={{ ...avatarStyle, transform: poke ? 'scale(0.85) rotate(-5deg)' : undefined }}
            onClick={() => { haptic.tap(); setPoke(true); setTimeout(() => setPoke(false), 150); }}
          >
            <img
              src={`${import.meta.env.BASE_URL}pets/${img}`}
              alt=""
              style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 'inherit', pointerEvents: 'none', transform: 'scale(1.05)' }}
            />
          </div>
          <div className="character-title">{cap(t(avatarKey, avatarFb))}</div>
          <div className="pet-progress-container">
            {nextPet ? (
              <>
                <div className="pet-prog-text">{t('next_pet_prog', 'ДО НОВОГО ПИТОМЦА: {left} LVL', { left: nextPet - level })}</div>
                <div className="pet-prog-bg">
                  <div className="pet-prog-fill" style={{ width: `${Math.max(0, ((level - prevPet) / (nextPet - prevPet)) * 100)}%` }} />
                </div>
              </>
            ) : (
              <>
                <div className="pet-prog-text" style={{ color: 'var(--gold)' }}>{t('max_pet_prog', 'МАКСИМАЛЬНЫЙ УРОВЕНЬ!')}</div>
                <div className="pet-prog-bg">
                  <div className="pet-prog-fill" style={{ width: '100%', background: 'var(--orange)' }} />
                </div>
              </>
            )}
          </div>
        </div>

        <div className="profile-actions">
          <button className="action-btn calendar-btn" onClick={() => navigate('/calendar')}>
            <span className="action-icon">📅</span><span>{t('btn_calendar', 'КАЛЕНДАРЬ')}</span>
          </button>
          <button className="action-btn inventory-btn" onClick={() => navigate('/cases')}>
            <span className="action-icon">🎒</span><span>{t('btn_inventory', 'ИНВЕНТАРЬ')}</span>
          </button>
        </div>

        <div className="wallet-card" onClick={() => navigate('/topup')}>
          <div className="wallet-info">
            <div className="wallet-icon">⏳</div>
            <div>
              <div className="wallet-label">{t('wallet_balance_short', 'БАЛАНС')}</div>
              <div className="wallet-val">{fmt(p.coins)}</div>
            </div>
          </div>
          <button className="topup-btn">{t('btn_topup', 'ПОПОЛНИТЬ')}</button>
        </div>

        <div className="cyber-farm-banner" onClick={() => navigate('/farm')}>
          <div className="cf-left">
            <div className="cf-icon">⚡</div>
            <div>
              <div className="cf-title">{t('farm_title', 'CYBER FARM')}</div>
              <div className="cf-desc">{t('farm_desc', 'Майни искры в фоновом режиме!')}</div>
            </div>
          </div>
          <div className="cf-arrow">▶</div>
        </div>


        <h3 className="section-title">{t('achievements_title', 'ЭВОЛЮЦИЯ')}</h3>
        <div className="ach-grid">
          {ACHIEVEMENTS.map(([th, emoji], i) => {
            const prev = i === 0 ? 0 : ACHIEVEMENTS[i - 1][0];
            let cls = 'locked';
            let width = 0;
            if (level >= th) cls = 'active';
            else if (!nextAchFound) { cls = 'in-progress'; nextAchFound = true; width = ((level - prev) / (th - prev)) * 100; }
            return (
              <div key={th} className={`ach-box ${cls}`}>
                <span className="ach-emoji">{emoji}</span>
                <span className="ach-txt">{th} LVL</span>
                <div className="ach-prog"><div className="ach-prog-fill" style={{ width: `${Math.max(0, width)}%` }} /></div>
              </div>
            );
          })}
        </div>
      </main>

      <div className={`lvl-up-overlay${levelUp ? ' show' : ''}`}>
        <div className="lvl-up-card">
          <div className="lvl-up-icon">🌟</div>
          <div className="lvl-up-title">{t('lvl_up_title', 'НОВЫЙ УРОВЕНЬ!')}</div>
          <div className="lvl-up-desc">{t('lvl_up_desc', 'Ты достиг {lvl} уровня!', { lvl: levelUp ?? level })}</div>
          <button className="lvl-up-btn" onClick={() => { haptic.tap(); setLevelUp(null); }}>{t('btn_continue', 'ПРОДОЛЖИТЬ')}</button>
        </div>
      </div>
    </Page>
  );
}
