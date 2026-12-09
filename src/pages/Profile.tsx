import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { Badge, ACHIEVEMENTS } from '../components/Badge';
import { CalendarIcon, CoinIcon, FlameIcon, IconChevron, IconGear} from '../components/Icons';
import { useI18n } from '../lib/i18n';
import { usePlayer } from '../lib/game';
import { daysSince, fmt } from '../lib/format';
import { CHAPTERS, NEXT_TEASER } from '../story/content';
import { haptic } from '../lib/telegram';
import { liveStreak } from './Home';
import { StoryMeCard } from '../story/StoryCard';
import { chapterOf, episodeFor, storyLevel } from '../story/progress';


const LINKS = [
  { to: '/cases', icon: '📦', key: 'profile_link_parcels', fb: 'Посылки от бабы Зины', c: 'pink' },
  { to: '/calendar', icon: '🥧', key: 'profile_link_gifts', fb: 'Гостинцы от бабы Зины', c: 'blue' },
  { to: '/quests', icon: '🎯', key: 'profile_link_quests', fb: 'Задания', c: 'orange' },
  { to: '/topup', icon: '💎', key: 'profile_link_topup', fb: 'Пополнить TIME', c: 'orange' },
];

export default function Profile() {
  const { t, lang } = useI18n();
  const navigate = useNavigate();
  const { data: p } = usePlayer();
  const [poke, setPoke] = useState(0);

  if (!p) return <Page name="profile" tab="profile"><main><div className="wt-empty">…</div></main></Page>;

  // Levels are retired: pets, names and medals open one per story episode.
  const eps = p.story_eps ?? 0;
  const level = storyLevel(eps);
  const ch = chapterOf(eps);
  const pct = Math.min(1, ch.inChapter / ch.size);
  const streak = liveStreak(p.streak, p.last_played_date, p.streak_shield_until);
  const name = p.display_name || p.username;
  const chTitle = CHAPTERS[ch.chapter - 1]?.title ?? (ch.chapter === NEXT_TEASER.n ? NEXT_TEASER.title : undefined);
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
            aria-label={name}
          >
            <svg className="pf-ring" viewBox="0 0 160 160" aria-hidden="true">
              <circle cx="80" cy="80" r={R} className="pf-ring-bg" />
              <circle cx="80" cy="80" r={R} className="pf-ring-fg" strokeDasharray={`${ring * Math.max(0.02, pct)} ${ring}`} transform="rotate(-90 80 80)" />
            </svg>
            {p.photo_url ? <img src={p.photo_url} alt="" /> : <span className="pf-initial">{name.slice(0, 1).toUpperCase()}</span>}
            <span className="pf-lvl">{eps}</span>
          </button>
          <div className="pf-name">
            {name}
            {p.title && <span className={`wt-title-badge ${p.title.toLowerCase()}`}>{p.title}</span>}
          </div>
          <div className="pf-sub">{chTitle ? (lang === 'uk' ? chTitle.uk : chTitle.ru) : ''}</div>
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
