import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { Mascot } from '../components/Mascot';
import { IconChevron } from '../components/Icons';
import { T, useI18n } from '../lib/i18n';
import { supabase, rpc } from '../lib/supabase';
import { expToNext, usePlayer, useProgress, wpClaimable, wpLevelInfo } from '../lib/game';
import { cap, fmt, petEmoji } from '../lib/format';
import { ModeGrid, recommendedMode, useStartMode } from './Mode';
import { askWriteAccess } from '../lib/notify';
import { tg } from '../lib/telegram';
import { useAction } from '../lib/game';

interface Leader { username: string; display_name: string | null; title: string | null; role: string; level: number; photo_url: string | null; created_at: string }
interface FeedEvent { id: number; username: string; event_type: string; event_val: string | null; created_at: string }

const FEED: Record<string, { icon: string; c: string; key: string; fb: string; inline?: boolean }> = {
  lvl_up: { icon: '⭐', c: 'yellow', key: 'feed_lvl_up', fb: 'Достиг <span class="feed-val">{val}</span> уровня!' },
  new_pet: { icon: '🐾', c: 'primary', key: 'feed_new_pet', fb: 'Открыл питомца за <span class="feed-val">{val}</span> LVL!' },
  speed_combo: { icon: '🔥', c: 'orange', key: 'feed_speed_combo', fb: 'Сделал комбо <span class="feed-val">x{val}</span> в Speed Rush!' },
  pair_lvl: { icon: '🧩', c: 'green', key: 'feed_pair_lvl', fb: 'Прошел <span class="feed-val">{val}</span> уровень в Найди пару!' },
  tf_lvl: { icon: '⚖️', c: 'blue', key: 'feed_tf_lvl', fb: 'Дошел до <span class="feed-val">{val}</span> уровня в True/False!' },
  tower: { icon: '🏗️', c: 'primary', key: 'feed_tower', fb: 'Построил башню в <span class="feed-val">{val}</span> блоков!' },
  ninja_combo: { icon: '⚔️', c: 'red', key: 'feed_ninja_combo', fb: 'Оформил комбо <span class="feed-val">x{val}</span> в Neon Ninja!' },
  echo_lvl: { icon: '🔊', c: 'teal', key: 'feed_echo_lvl', fb: 'Дошел до <span class="feed-val">{val}</span> уровня в Neon Echo!' },
  wp_lvl: { icon: '🏆', c: 'yellow', key: 'live_wp_lvl', fb: '<b>{user}</b> достиг <b>{val} уровня</b> Word Pass!', inline: true },
  wp_vip: { icon: '👑', c: 'yellow', key: 'live_wp_vip', fb: '<b>{user}</b> купил VIP Word Pass!', inline: true },
};
FEED.live_wp_lvl = FEED.wp_lvl;
FEED.live_wp_vip = FEED.wp_vip;

function useTimeAgo() {
  const { t } = useI18n();
  return (iso: string) => {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return t('time_now_v2', 'сейчас');
    if (s < 3600) return `${Math.floor(s / 60)} ${t('time_min_v2', 'мин')}`;
    if (s < 86400) return `${Math.floor(s / 3600)} ${t('time_hours_v2', 'ч')}`;
    return `${Math.floor(s / 86400)} ${t('time_days_v2', 'дн')}`;
  };
}

/** Streak as shown today: it is already lost if the last game was before yesterday. */
export function liveStreak(streak: number, last: string | null) {
  if (!last || !streak) return 0;
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const lp = new Date(last); lp.setHours(0, 0, 0, 0);
  return (today.getTime() - lp.getTime()) / 86_400_000 > 1 ? 0 : streak;
}

export default function Home() {
  const { t, languages, lang } = useI18n();
  const uk = lang === 'uk';
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: me } = usePlayer();
  const wp = wpLevelInfo(me?.wp_exp ?? 0);
  const wpReady = wpClaimable(me);
  const progress = useProgress();
  const start = useStartMode();
  const timeAgo = useTimeAgo();
  const { run } = useAction();

  // Reminders: ask once for permission to write, and re-enable a player who allowed it after blocking the bot.
  useEffect(() => {
    if (!me || !tg?.initData || me.notify_enabled === false) return;
    const allowed = tg.initDataUnsafe.user?.allows_write_to_pm;
    if (allowed) { if (me.bot_blocked) void run('set_notify', { p_on: true }, { silent: true }).catch(() => {}); return; }
    if (localStorage.getItem('wt_wa_asked')) return;
    const id = window.setTimeout(async () => {
      localStorage.setItem('wt_wa_asked', '1');
      if (await askWriteAccess()) void run('set_notify', { p_on: true }, { silent: true }).catch(() => {});
    }, 2500);
    return () => window.clearTimeout(id);
  }, [me?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const level = me?.level ?? 1;
  const need = expToNext(level);
  const streak = me ? liveStreak(me.streak, me.last_played_date) : 0;
  const playedToday = !!me?.last_played_date && new Date(me.last_played_date).toDateString() === new Date().toDateString();
  const next = recommendedMode(level);
  const nextLvl = progress.data?.find((p) => p.mode === next.progress)?.level;
  const target = languages.find((l) => l.code === me?.target_lang);
  const name = me?.display_name || me?.username || '';

  const hello = playedToday
    ? t('home_hello_done', 'Отлично, {name}! Сегодня ты уже занимался. Ещё раунд?', { name })
    : streak > 0
      ? t('home_hello_streak', '{name}, у тебя серия {n} дн. Сыграй сегодня, чтобы её не потерять!', { name, n: streak })
      : t('home_hello_new', 'Привет, {name}! Пять минут в день, и слова запомнятся сами.', { name });

  return (
    <Page name="main" tab="home">
      <main>
        <div className="wt-header">
          <button className="home-lang" onClick={() => navigate('/settings')} aria-label={t('settings_target_label', 'Изучаю язык')}>
            <span className="flag">{target?.flag ?? '🌍'}</span>
          </button>
          <div className="wt-header-right">
            <div className="wt-pill" title="streak"><span className="ico">🔥</span>{streak}</div>
            <div className="wt-pill" onClick={() => navigate('/topup')}><span className="ico">⏳</span>{fmt(me?.coins ?? 0)}</div>
          </div>
        </div>

        <section className="home-hero">
          <Mascot size={104} mood={playedToday ? 'cheer' : 'happy'} bob />
          <div className="wt-speech">{hello}</div>
        </section>

        <section className="wt-card home-level">
          <div className="home-level-row">
            <div className="home-level-num">{level}</div>
            <div className="home-level-info">
              <div className="home-level-title">{t('home_level', 'Уровень {lvl}', { lvl: level })}</div>
              <div className="wt-progress"><i style={{ width: `${Math.min(100, ((me?.exp ?? 0) / need) * 100)}%` }} /></div>
              <div className="home-level-sub">{t('home_exp_left', 'Ещё {n} EXP до следующего уровня', { n: Math.max(0, need - (me?.exp ?? 0)) })}</div>
            </div>
          </div>
        </section>

        <div className="wt-card tap home-story" onClick={() => navigate('/story')}>
          <img src={`${import.meta.env.BASE_URL}story/zina-cut.png`} alt="" />
          <div className="home-story-text">
            <small>{uk ? 'Новий режим · Розділ 1' : 'Новый режим · Глава 1'}</small>
            <b>{uk ? 'Ба, я доїхав!' : 'Ба, я доехал!'}</b>
            <span>{uk ? 'Онук-«поліглот» полетів не туди. Рятуй!' : 'Внук-«полиглот» улетел не туда. Выручай!'}</span>
          </div>
          <IconChevron />
        </div>

        <button className="wt-btn green big block home-play" onClick={() => start(next)}>
          <span className="home-play-ico">▶</span>
          <span className="home-play-text">
            <span>{t('btn_play_v2', 'Играть')}</span>
            <small>{cap(t(`${next.key}_title`, next.title))}{nextLvl ? ` · ${t('mode_your_lvl', 'Уровень {lvl}', { lvl: nextLvl })}` : ''}</small>
          </span>
        </button>

        <h2 className="wt-section-title">
          {t('home_games', 'Игры')}
          <small onClick={() => navigate('/play')} role="button">{t('see_all', 'Все')} ›</small>
        </h2>
        <ModeGrid />

        <div className="wt-card tap home-wp" onClick={() => navigate('/wordpass')}>
          <div className="home-wp-ico">❄️</div>
          <div className="home-wp-text">
            <div className="home-wp-title">WordPass 2027 <span className="home-wp-lvl">· {wp.level}</span></div>
            <div className="home-wp-desc">{wpReady > 0 ? t('wp_ready', 'Награды ждут: {n}', { n: wpReady }) : t('wp_home_desc', 'Зимний сезон до 2 января')}</div>
            <div className="home-wp-bar"><i style={{ width: `${Math.min(100, (wp.inLevel / wp.need) * 100)}%` }} /></div>
          </div>
          <IconChevron />
          {wpReady > 0 && <span className="wt-count">{wpReady}</span>}
        </div>

        <h2 className="wt-section-title">{t('home_leaders', 'Лучшие игроки')}</h2>
        <div className="wt-card home-list">
          {!leaders.data && <div className="wt-empty">{t('loading_v2', 'Загрузка…')}</div>}
          {leaders.data?.map((u, i) => {
            const isMe = !!me && u.username.toLowerCase() === me.username.toLowerCase();
            return (
              <div key={u.username} className={`lb-row${isMe ? ' me' : ''}`}>
                <div className={`lb-rank r${i + 1}`}>{i + 1}</div>
                <div className="lb-pet">{petEmoji(u.level || 1)}</div>
                <div className="lb-name">{u.display_name || u.username}{isMe && <span className="lb-you">{t('lb_you_v2', 'вы')}</span>}</div>
                <div className="lb-lvl">{u.level || 1} <small>LVL</small></div>
              </div>
            );
          })}
        </div>

        <h2 className="wt-section-title">{t('home_feed', 'Что происходит')}</h2>
        <div className="wt-card home-list">
          {!feed.data && <div className="wt-empty">{t('loading_v2', 'Загрузка…')}</div>}
          {feed.data?.length === 0 && <div className="wt-empty">{t('feed_empty_v2', 'Пока тихо. Сыграй первым!')}</div>}
          {feed.data?.slice(0, 8).map((ev) => {
            const def = FEED[ev.event_type];
            if (!def) return null;
            return (
              <div className="feed-row" key={ev.id}>
                <div className="feed-ico" style={{ background: `var(--${def.c}-soft)` }}>{def.icon}</div>
                <div className="feed-body">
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
