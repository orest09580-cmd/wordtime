import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { T, useI18n } from '../lib/i18n';
import { supabase, rpc } from '../lib/supabase';
import { usePlayer } from '../lib/game';
import { daysSince, petEmoji } from '../lib/format';

interface Leader { username: string; display_name: string | null; title: string | null; role: string; level: number; photo_url: string | null; created_at: string }
interface FeedEvent { id: number; username: string; event_type: string; event_val: string | null; created_at: string }

const PROJECT_START = '2026-04-28T00:00:00';

const FEED: Record<string, { icon: string; cls?: string; style?: React.CSSProperties; key: string; fb: string; inline?: boolean }> = {
  lvl_up: { icon: '⭐', cls: 'icon-lvl', key: 'feed_lvl_up', fb: 'Достиг <span class="feed-val">{val}</span> уровня!' },
  new_pet: { icon: '🐾', cls: 'icon-pet', key: 'feed_new_pet', fb: 'Открыл питомца за <span class="feed-val">{val}</span> LVL!' },
  speed_combo: { icon: '🔥', cls: 'icon-rush', key: 'feed_speed_combo', fb: 'Сделал комбо <span class="feed-val">x{val}</span> в Speed Rush!' },
  brain_exchange: { icon: '🧠', cls: 'icon-brain', key: 'feed_brain_exchange', fb: 'Обменял искры на <span class="feed-val">{val} EXP</span> в Brain!' },
  pair_lvl: { icon: '🎴', cls: 'icon-game', key: 'feed_pair_lvl', fb: 'Прошел <span class="feed-val">{val}</span> уровень в Найди пару!' },
  tf_lvl: { icon: '⚖️', cls: 'icon-game', key: 'feed_tf_lvl', fb: 'Дошел до <span class="feed-val">{val}</span> уровня в True/False!' },
  tower: { icon: '🏢', cls: 'icon-game', key: 'feed_tower', fb: 'Построил башню в <span class="feed-val">{val}</span> блоков!' },
  ninja_combo: { icon: '⚔️', cls: 'icon-game', key: 'feed_ninja_combo', fb: 'Оформил комбо <span class="feed-val">x{val}</span> в Neon Ninja!' },
  echo_lvl: {
    icon: '🔊', key: 'feed_echo_lvl', fb: 'Дошел до <span class="feed-val">{val}</span> уровня в Neon Echo!',
    style: { background: 'rgba(0,255,136,0.15)', borderColor: 'var(--green)', boxShadow: '0 0 15px rgba(0,255,136,0.2)' },
  },
  wp_lvl: {
    icon: '🏆', key: 'live_wp_lvl', fb: '🎯 <b>{user}</b> достиг <b>{val} уровня</b> Word Pass!', inline: true,
    style: { background: 'rgba(212,175,55,0.15)', border: '1px solid var(--gold)', boxShadow: '0 0 15px rgba(212,175,55,0.3)' },
  },
  wp_vip: {
    icon: '👑', key: 'live_wp_vip', fb: '👑 <b>{user}</b> купил премиальный VIP Word Pass!', inline: true,
    style: { background: 'rgba(212,175,55,0.15)', border: '1px solid var(--gold)', boxShadow: '0 0 15px rgba(212,175,55,0.3)' },
  },
};
FEED.live_wp_lvl = FEED.wp_lvl;
FEED.live_wp_vip = FEED.wp_vip;

function useTimeAgo() {
  const { t } = useI18n();
  return (iso: string) => {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return t('time_just_now', 'ТОЛЬКО ЧТО');
    if (s < 3600) return `${Math.floor(s / 60)} ${t('time_min', 'МИН')}`;
    if (s < 86400) return `${Math.floor(s / 3600)} ${t('time_hours', 'Ч')}`;
    return `${Math.floor(s / 86400)} ${t('time_days', 'ДН')}`;
  };
}

export default function Home() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = usePlayer();
  const timeAgo = useTimeAgo();

  const stats = useQuery({ queryKey: ['hub_stats'], queryFn: () => rpc<{ players: number }>('hub_stats') });
  const leaders = useQuery({ queryKey: ['leaderboard', 5], queryFn: () => rpc<Leader[]>('leaderboard', { p_limit: 5 }) });
  const feed = useQuery({
    queryKey: ['feed'],
    queryFn: async () => {
      const { data, error } = await supabase.from('feed_events').select('*').order('created_at', { ascending: false }).limit(15);
      if (error) throw error;
      return data as FeedEvent[];
    },
  });

  // New events appear live.
  useEffect(() => {
    const ch = supabase
      .channel('feed')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'feed_events' }, (msg) => {
        qc.setQueryData<FeedEvent[]>(['feed'], (old) => [msg.new as FeedEvent, ...(old ?? [])].slice(0, 15));
      })
      .subscribe();
    return () => { void supabase.removeChannel(ch); };
  }, [qc]);

  return (
    <Page name="main" tab="home">
      <div className="bg-pattern" />
      <main id="main-hub" className="ready">
        <div className="brand-header">
          <h1 className="brand-logo">WordTime</h1>
        </div>

        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">{t('info_users', 'ИГРОКОВ')}</span>
            <div className="stat-value">{stats.data?.players ?? '...'}</div>
          </div>
          <div className="stat-card">
            <span className="stat-label">{t('info_project_age', 'В СЕТИ')}</span>
            <div className="stat-value">
              {daysSince(PROJECT_START)} <span style={{ fontSize: 10, color: '#888', marginLeft: 2 }}>{t('days_short', 'ДН.')}</span>
            </div>
          </div>
        </div>

        <div className="section-header">
          <div className="line" />
          <h2 className="section-title">{t('top_players_title', 'ЗАЛ СЛАВЫ')}</h2>
          <div className="line" />
        </div>

        <div className="leaderboard">
          {leaders.data?.map((u, i) => {
            const isMe = !!me && u.username.toLowerCase() === me.username.toLowerCase();
            const rank = i + 1;
            return (
              <div key={u.username} className={`leader-item${isMe ? ' is-me' : ''}`}>
                <div className={`rank-box ${rank <= 3 ? `rank-${rank}` : 'rank-default'}`}>{rank}</div>
                <div className="leader-info">
                  <div className="leader-name">
                    {u.username.toUpperCase()}{' '}
                    {isMe && <span style={{ color: 'var(--gold)', fontSize: 9 }}>{t('lb_you', '(ВЫ)')}</span>}
                    <span className="pet-mini-icon">{petEmoji(u.level || 1)}</span>
                  </div>
                  <div className="leader-meta">
                    {t('lb_days', 'ДНЕЙ:')} <span>{daysSince(u.created_at)}</span>
                  </div>
                </div>
                <div className="leader-lvl">LVL {u.level || 1}</div>
              </div>
            );
          })}
        </div>

        <div className="wp-banner-link" onClick={() => navigate('/wordpass')}>
          <div className="wp-link-left">
            <div className="wp-link-icon">🏆</div>
            <div>
              <div className="wp-link-title">WORD PASS</div>
              <div className="wp-link-desc">{t('wp_main_desc', 'Забирай награды сезона!')}</div>
            </div>
          </div>
          <div className="wp-link-arrow">▶</div>
        </div>

        <div className="section-header">
          <div className="line" />
          <h2 className="section-title">{t('live_feed_title', 'ЛЕНТА СОБЫТИЙ')}</h2>
          <div className="line" />
        </div>

        <div className="live-feed-container">
          {!feed.data && <div className="wt-empty">{t('loading', 'ЗАГРУЗКА...')}</div>}
          {feed.data?.length === 0 && <div className="wt-empty">{t('feed_empty', 'Пока нет событий...')}</div>}
          {feed.data?.map((ev) => {
            const def = FEED[ev.event_type];
            if (!def) return null;
            return (
              <div className="feed-item" key={ev.id}>
                <div className={`feed-icon${def.cls ? ` ${def.cls}` : ''}`} style={def.style}>{def.icon}</div>
                <div className="feed-content">
                  {!def.inline && <div className="feed-user">{ev.username}</div>}
                  <T as="div" className="feed-text" k={def.key} fb={def.fb} vars={{ val: ev.event_val ?? '', lvl: ev.event_val ?? '', user: ev.username }} />
                </div>
                <div className="feed-time">{timeAgo(ev.created_at)}</div>
              </div>
            );
          })}
        </div>
      </main>
    </Page>
  );
}
