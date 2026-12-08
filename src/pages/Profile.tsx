import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { Badge, ACHIEVEMENTS } from '../components/Badge';
import { CalendarIcon, CoinIcon, FlameIcon, IconChevron, IconGear} from '../components/Icons';
import { useI18n } from '../lib/i18n';
import { usePlayer } from '../lib/game';
import { cap, daysSince, fmt, petImage, PET_LEVELS } from '../lib/format';
import { haptic } from '../lib/telegram';
import { liveStreak } from './Home';
import { StoryMeCard } from '../story/StoryCard';
import { chapterOf, episodeFor, storyLevel } from '../story/progress';

const AVATAR_NAMES: [number, string][] = [
  [1, 'Котенок-Новичок'], [10, 'Любопытный Бродяга'], [25, 'Уверенный Кот'], [50, 'Деловой Хищник'], [75, 'Босс Района'],
  [100, 'Теневой Магнат'], [125, 'Кошачий Дон'], [150, 'Верный Пес'], [175, 'Опытный Охотник'], [200, 'Волк-Одиночка'],
  [225, 'Страж Порядка'], [250, 'Свирепый Вожак'], [275, 'Альфа-Дог'], [300, 'Гроза Улиц'], [350, 'Повелитель Стаи'], [400, 'Свободный Человек'],
];

const LINKS = [
  { to: '/cases', icon: '🎁', key: 'profile_link_cases', fb: 'Инвентарь и кейсы', c: 'pink' },
  { to: '/calendar', icon: '📅', key: 'profile_link_calendar', fb: 'Ежедневные награды', c: 'blue' },
  { to: '/farm', icon: '⚡', key: 'profile_link_farm', fb: 'Кибер-ферма', c: 'primary' },
  { to: '/topup', icon: '💎', key: 'profile_link_topup', fb: 'Пополнить TIME', c: 'orange' },
];

export default function Profile() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { data: p } = usePlayer();
  const [poke, setPoke] = useState(0);

  if (!p) return <Page name="profile" tab="profile"><main><div className="wt-empty">…</div></main></Page>;

  // Levels are retired: pets, names and medals open one per story episode.
  const eps = p.story_eps ?? 0;
  const level = storyLevel(eps);
  const ch = chapterOf(eps);
  const pct = Math.min(1, ch.inChapter / ch.size);
  const streak = liveStreak(p.streak, p.last_played_date);
  const [avLvl, avName] = [...AVATAR_NAMES].reverse().find(([l]) => level >= l) ?? AVATAR_NAMES[0];
  const nextPet = PET_LEVELS.find((l) => l > level);
  const prevPet = [...PET_LEVELS].reverse().find((l) => l <= level) ?? 1;
  const done = ACHIEVEMENTS.filter((a) => level >= a.level).length;
  const R = 70;
  const ring = 2 * Math.PI * R;

  return (
    <Page name="profile" tab="profile">
      <main>
        <div className="wt-header">
          <h1>{t('tab_profile_v2', 'Профиль')}</h1>
          <button className="wt-icon-btn" aria-label={t('settings_title_v2', 'Настройки')} onClick={() => { haptic.tap(); navigate('/settings'); }}><IconGear /></button>
        </div>

        <section className="wt-card pf-hero">
          <div className="pf-hero-bg" />
          <button
            className={`pf-avatar${poke ? ' poke' : ''}`} key={poke}
            onClick={() => { haptic.tap(); setPoke((n) => n + 1); }}
            aria-label={avName}
          >
            <svg className="pf-ring" viewBox="0 0 160 160" aria-hidden="true">
              <circle cx="80" cy="80" r={R} className="pf-ring-bg" />
              <circle cx="80" cy="80" r={R} className="pf-ring-fg" strokeDasharray={`${ring * Math.max(0.02, pct)} ${ring}`} transform="rotate(-90 80 80)" />
            </svg>
            <img src={petImage(level)} alt="" />
            <span className="pf-lvl">{eps}</span>
          </button>
          <div className="pf-name">
            {p.display_name || p.username}
            {p.title && <span className={`wt-title-badge ${p.title.toLowerCase()}`}>{p.title}</span>}
          </div>
          <div className="pf-sub">{cap(t(`avatar_lvl_${avLvl}`, avName))}</div>
          <div className="pf-exp">
            <div className="wt-progress"><i style={{ width: `${pct * 100}%` }} /></div>
            <span>{t('pf_story_prog', 'Глава {c} · {n} из {m} эпизодов', { c: ch.chapter, n: ch.inChapter, m: ch.size })}</span>
          </div>
        </section>

        <StoryMeCard />

        <div className="pf-stats">
          <div className="pf-stat"><span className="pf-stat-ico"><FlameIcon off={!streak} /></span><b>{streak}</b><small>{t('pf_streak', 'дней подряд')}</small></div>
          <div className="pf-stat" onClick={() => navigate('/topup')}><span className="pf-stat-ico"><CoinIcon /></span><b>{fmt(p.coins)}</b><small>TIME</small></div>
          <div className="pf-stat"><span className="pf-stat-ico">⭐</span><b>{fmt(p.wp_exp)}</b><small>{t('pf_wp_xp', 'опыт Word Pass')}</small></div>
          <div className="pf-stat"><span className="pf-stat-ico"><CalendarIcon /></span><b>{daysSince(p.created_at)}</b><small>{t('pf_days', 'дней в игре')}</small></div>
        </div>

        {nextPet && (
          <div className="wt-card pf-pet">
            <img src={petImage(nextPet)} alt="" className="pf-pet-next" />
            <div className="pf-pet-info">
              <div className="pf-pet-title">{t('pf_next_pet_ep', 'Новый питомец через {n} эп.', { n: episodeFor(nextPet) - eps })}</div>
              <div className="wt-progress"><i style={{ width: `${Math.max(4, ((eps - episodeFor(prevPet)) / Math.max(1, episodeFor(nextPet) - episodeFor(prevPet))) * 100)}%`, background: 'var(--primary)' }} /></div>
            </div>
          </div>
        )}

        <h2 className="wt-section-title">{t('pf_achievements', 'Достижения')} <small>{done} / {ACHIEVEMENTS.length}</small></h2>
        <div className="wt-card pf-ach">
          {ACHIEVEMENTS.map((a, i) => {
            const prev = i === 0 ? 0 : ACHIEVEMENTS[i - 1].level;
            const state = level >= a.level ? 'done' : level >= prev ? 'next' : 'locked';
            return (
              <div key={a.level} className={`pf-ach-item ${state}`}>
                <Badge a={a} index={i} state={state} progress={(eps - episodeFor(prev || 1)) / Math.max(1, episodeFor(a.level) - episodeFor(prev || 1))} />
                <div className="pf-ach-name">{t(a.key, a.name)}</div>
                <div className="pf-ach-lvl">{state === 'done' ? t('pf_ach_done', 'Получено') : t('pf_ach_ep', 'Эпизод {n}', { n: episodeFor(a.level) })}</div>
              </div>
            );
          })}
        </div>

        <div className="wt-card pf-links">
          {LINKS.map((l) => (
            <button key={l.to} className="pf-link" onClick={() => { haptic.tap(); navigate(l.to); }}>
              <span className="pf-link-ico" style={{ background: `var(--${l.c}-soft)` }}>{l.icon}</span>
              <span className="pf-link-text">{t(l.key, l.fb)}</span>
              <IconChevron />
            </button>
          ))}
        </div>
      </main>
    </Page>
  );
}
