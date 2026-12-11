import { useNavigate } from 'react-router-dom';
import { GameIcon } from './Mode';
import { Emo, Ico } from '../components/Ico';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { useAction, usePlayer } from '../lib/game';
import { haptic } from '../lib/telegram';
import { fmt } from '../lib/format';
import { ChannelQuest } from '../components/ChannelQuest';

interface Stage { goal: number; c: number; p: number }
interface L { ru: string; uk: string }
/** `game`: lesson quests show the game's 3D picture (public/games). */
interface Quest { id: string; icon: string; game?: string; color: string; title: L; task: L; stages: Stage[] }

const s = (goal: number, c: number, p: number): Stage => ({ goal, c, p });
const r = (ru: string, uk: string): L => ({ ru, uk });

// Must match wt_private.quest_stages on the server, which is what actually pays out (TIME and Сила, in %).
const GROUPS: { title: L; quests: Quest[] }[] = [
  {
    title: r('История', 'Історія'),
    quests: [
      { id: 'chapters_done', icon: '📕', color: 'orange', title: r('Летопись внука', 'Літопис онука'), task: r('Пройти глав: {goal}', 'Пройти розділів: {goal}'), stages: [s(1, 100, 50), s(2, 250, 100), s(3, 400, 150), s(5, 800, 200), s(10, 2000, 300)] },
      { id: 'story_eps', icon: '📖', color: 'pink', title: r('Внук в дороге', 'Онук у дорозі'), task: r('Пройти эпизодов: {goal}', 'Пройти епізодів: {goal}'), stages: [s(3, 50, 50), s(10, 150, 100), s(20, 300, 150), s(30, 500, 200), s(50, 1000, 300)] },
    ],
  },
  {
    title: r('Каждый день', 'Щодня'),
    quests: [
      { id: 'streak_best', icon: '🔥', color: 'red', title: r('Огонёк не гаснет', 'Вогник не згасає'), task: r('Серия {goal} дней подряд', 'Серія {goal} днів поспіль'), stages: [s(3, 50, 30), s(7, 150, 60), s(14, 300, 100), s(30, 700, 200), s(60, 1500, 300)] },
      { id: 'days_online', icon: '🗓️', color: 'blue', title: r('Старожила', 'Старожил'), task: r('Играть {goal} дней (урок или эпизод)', 'Грати {goal} днів (урок або епізод)'), stages: [s(7, 50, 50), s(14, 150, 100), s(30, 500, 200)] },
      { id: 'gifts_claimed', icon: '🥧', color: 'yellow', title: r('Бабушкин любимчик', 'Бабусин улюбленець'), task: r('Забрать гостинцев: {goal}', 'Забрати гостинців: {goal}'), stages: [s(3, 50, 30), s(10, 150, 60), s(25, 350, 100), s(60, 900, 200)] },
      { id: 'cases_opened', icon: '📦', color: 'teal', title: r('Почта от Зины', 'Пошта від Зіни'), task: r('Открыть посылок: {goal}', 'Відкрити посилок: {goal}'), stages: [s(1, 50, 30), s(5, 150, 60), s(15, 400, 100), s(40, 1000, 200)] },
    ],
  },
  {
    title: r('Уроки', 'Уроки'),
    quests: [
      { id: 'pair_level', game: 'find', icon: '🧩', color: 'green', title: r('Мастер пар', 'Майстер пар'), task: r('Уровень {goal} в «Найди пару»', 'Рівень {goal} у «Знайди пару»'), stages: [s(50, 75, 50), s(100, 200, 100), s(150, 450, 150), s(200, 1000, 200)] },
      { id: 'tf_level', game: 'true', icon: '⚖️', color: 'blue', title: r('Детектор лжи', 'Детектор брехні'), task: r('Уровень {goal} в «Правда или ложь»', 'Рівень {goal} у «Правда чи брехня»'), stages: [s(25, 50, 50), s(75, 175, 100), s(150, 400, 150), s(250, 1000, 200)] },
      { id: 'rush_rounds', game: 'rush', icon: '⚡', color: 'orange', title: r('Спидраннер', 'Спідранер'), task: r('Раундов в Speed Rush: {goal}', 'Раундів у Speed Rush: {goal}'), stages: [s(10, 75, 50), s(20, 200, 100), s(30, 500, 200)] },
      { id: 'tower_height', game: 'tower', icon: '🏗️', color: 'primary', title: r('Архитектор', 'Архітектор'), task: r('Башня из {goal} блоков', 'Вежа з {goal} блоків'), stages: [s(10, 50, 50), s(25, 125, 100), s(50, 300, 150), s(75, 600, 200)] },
      { id: 'ninja_combo', game: 'ninja', icon: '⚔️', color: 'red', title: r('Мастер катаны', 'Майстер катани'), task: r('Комбо x{goal} в «Ниндзя слов»', 'Комбо x{goal} у «Ніндзя слів»'), stages: [s(20, 50, 50), s(40, 150, 100), s(60, 400, 200)] },
    ],
  },
  {
    title: r('Друзья и сезон', 'Друзі та сезон'),
    quests: [
      { id: 'invite_friends', icon: '🤝', color: 'pink', title: r('Амбассадор', 'Амбасадор'), task: r('Пригласить друзей: {goal}', 'Запросити друзів: {goal}'), stages: [s(1, 100, 100), s(5, 250, 150), s(10, 500, 200), s(25, 1250, 300)] },
      { id: 'wp_level', icon: '❄️', color: 'blue', title: r('WordPass элита', 'WordPass еліта'), task: r('Уровень {goal} в WordPass', 'Рівень {goal} у WordPass'), stages: [s(10, 100, 50), s(20, 250, 100), s(30, 500, 200)] },
    ],
  },
];

export default function Quests() {
  const { t, lang } = useI18n();
  const uk = lang === 'uk';
  const tx = (l: L, vars: Record<string, string | number> = {}) => (uk ? l.uk : l.ru).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: p } = usePlayer();
  const { run, busy } = useAction();
  const progress = useQuery({
    queryKey: ['quest_progress'],
    queryFn: () => rpc<{ values: Record<string, number>; claimed: Record<string, number> }>('quest_progress'),
  });

  async function claim(id: string, stage: number) {
    if (busy) return;
    haptic.tap();
    try {
      await run('complete_quest', { p_quest: id, p_stage: stage });
      haptic.success();
      qc.invalidateQueries({ queryKey: ['quest_progress'] });
    } catch { /* toast already shown */ }
  }

  const claimed = progress.data?.claimed ?? p?.claimed_quests ?? {};
  const values = progress.data?.values ?? {};
  const all = GROUPS.flatMap((g) => g.quests);
  const state = (q: Quest) => {
    const done = claimed[q.id] ?? 0;
    const finished = done >= q.stages.length;
    const stage = q.stages[finished ? q.stages.length - 1 : done];
    const val = values[q.id] ?? 0;
    return { done, finished, stage, val, ready: !finished && val >= stage.goal };
  };
  const ready = all.filter((q) => state(q).ready).length;
  const stagesDone = all.reduce((n, q) => n + Math.min(state(q).done, q.stages.length), 0);
  const stagesAll = all.reduce((n, q) => n + q.stages.length, 0);

  return (
    <Page name="quests" back="/">
      <main id="main-content">
        <div className="wt-header">
          <BackLink to="/" k="tab_story" fb="История" />
          <div className="wt-pill" onClick={() => navigate('/shop')}><span className="ico"><Ico name="time" /></span>{fmt(p?.coins ?? 0)}</div>
        </div>

        <div className="qx-hero">
          <div className="qx-hero-top">
            <div>
              <h1>{t('tab_quests_v2', 'Задания')}</h1>
              <span>{uk ? 'Виконуй і забирай TIME та енергетики' : 'Выполняй и забирай TIME и энергетики'}</span>
            </div>
            <div className="qx-hero-ico"><Ico name="quest" /></div>
          </div>
          <div className="qx-hero-bar"><i style={{ width: `${stagesAll ? (stagesDone / stagesAll) * 100 : 0}%` }} /></div>
          <div className="qx-hero-row">
            <span>{uk ? 'Виконано етапів' : 'Выполнено этапов'}: <b>{stagesDone}/{stagesAll}</b></span>
            {ready > 0 && <span className="qx-ready">{uk ? 'Можна забрати' : 'Можно забрать'}: {ready}</span>}
          </div>
        </div>

        {/* Special quest: join the channel (edge function channel-quest checks it with Telegram). */}
        <ChannelQuest done={(claimed.channel ?? 0) > 0} />

        {!progress.data && <div className="wt-empty">{t('loading_v2', 'Загрузка…')}</div>}

        {progress.data && GROUPS.map((g) => {
          // Ready quests first, finished ones last.
          const list = [...g.quests].sort((a, b) => {
            const sa = state(a), sb = state(b);
            return (sb.ready ? 1 : 0) - (sa.ready ? 1 : 0) || (sa.finished ? 1 : 0) - (sb.finished ? 1 : 0);
          });
          return (
            <section key={g.title.ru} className="qx-group">
              <h2 className="wt-section-title">{tx(g.title)}</h2>
              <div className="qx-list">
                {list.map((q) => {
                  const { done, finished, stage, val, ready: canClaim } = state(q);
                  const pct = finished ? 100 : Math.min(100, (val / stage.goal) * 100);
                  return (
                    <div
                      key={q.id}
                      className={`qx-card${finished ? ' done' : ''}${canClaim ? ' ready' : ''}`}
                      style={{ '--c': `var(--${q.color})`, '--cs': `var(--${q.color}-soft)`, '--cd': `var(--${q.color}-d)` } as React.CSSProperties}
                    >
                      <div className="qx-ico">{finished ? '✓' : q.game ? <GameIcon id={q.game} size="1.25em" /> : <Emo e={q.icon} />}</div>
                      <div className="qx-body">
                        <div className="qx-title">{tx(q.title)}</div>
                        <div className="qx-task">{finished ? (uk ? 'Усі етапи виконано' : 'Все этапы выполнены') : tx(q.task, { goal: stage.goal })}</div>
                        {!finished && (
                          <div className="qx-prog">
                            <div className="qx-bar"><i style={{ width: `${pct}%` }} /></div>
                            <span>{fmt(Math.min(val, stage.goal))}/{fmt(stage.goal)}</span>
                          </div>
                        )}
                        <div className="qx-foot">
                          <div className="qx-pips">
                            {q.stages.map((_, i) => <i key={i} className={i < done ? 'on' : i === done && !finished ? 'cur' : ''} />)}
                          </div>
                          {!finished && (
                            <div className="qx-rewards">
                              {stage.c > 0 && <span><Ico name="time" /> {stage.c}</span>}
                              {stage.p > 0 && <span><Ico name="drink" /> ×{Math.ceil(stage.p / 10)}</span>}
                            </div>
                          )}
                        </div>
                        {canClaim && (
                          <button className="qx-claim" disabled={busy} onClick={() => claim(q.id, done)}>
                            {uk ? 'Забрати нагороду' : 'Забрать награду'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>
    </Page>
  );
}
