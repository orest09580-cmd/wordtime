import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { useI18n } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { useAction, usePlayer } from '../lib/game';
import { haptic } from '../lib/telegram';
import { toast } from '../lib/toast';
import { fmt } from '../lib/format';

interface Stage { goal: number; c: number; x: number }
interface Quest { id: string; icon: string; key: string; title: string; desc: string; task: string; stages: Stage[] }

const s = (goal: number, c: number, x: number): Stage => ({ goal, c, x });

// Must match wt_private.quest_stages on the server, which is what actually pays out.
const QUESTS: Quest[] = [
  { id: 'days_online', icon: '🗓️', key: 'q_days', title: 'СТАРОЖИЛА ПРОЕКТА', desc: 'Будь с нами каждый день и забирай награды.', task: 'quest_task_days|Пробыть на проекте {goal} дней', stages: [s(7, 50, 100), s(14, 150, 250), s(30, 500, 750)] },
  { id: 'global_level', icon: '🌟', key: 'q_global', title: 'ГЛОБАЛЬНОЕ ПРЕВОСХОДСТВО', desc: 'Повышай свой глобальный уровень аккаунта.', task: 'quest_task_global|Достигнуть {goal} уровня аккаунта', stages: [s(25, 100, 0), s(50, 250, 0), s(100, 600, 0), s(150, 1250, 0), s(200, 2500, 0)] },
  { id: 'wp_level', icon: '🎫', key: 'q_wp', title: 'WORDPASS ЭЛИТА', desc: 'Прокачивай уровни в боевом пропуске.', task: 'quest_task_wp|Достигнуть {goal} уровня в WordPass', stages: [s(10, 100, 200), s(20, 250, 500), s(30, 500, 1000)] },
  { id: 'farm_buy', icon: '🏭', key: 'q_farm', title: 'МАГНАТ ФЕРМ', desc: 'Покупай и улучшай майнинг фермы.', task: 'quest_task_farm|Купить ферму V-{goal}', stages: [s(1, 50, 100), s(2, 150, 300), s(3, 300, 600), s(4, 750, 1500)] },
  { id: 'pair_level', icon: '🎴', key: 'q_pair', title: 'МАСТЕР ПАР', desc: 'Достигни крутых высот в режиме "Найди пару".', task: 'quest_task_pair|Достигнуть {goal} уровня в Найди пару', stages: [s(50, 75, 150), s(100, 200, 400), s(150, 450, 750), s(200, 1000, 1500)] },
  { id: 'tf_level', icon: '⚖️', key: 'q_tf', title: 'ДЕТЕКТОР ЛЖИ', desc: 'Прокачай свои инстинкты в режиме True/False.', task: 'quest_task_tf|Достигнуть {goal} уровня в True/False', stages: [s(25, 50, 100), s(75, 175, 350), s(150, 400, 800), s(250, 1000, 2000)] },
  { id: 'rush_rounds', icon: '🔥', key: 'q_rush', title: 'СПИДРАННЕР', desc: 'Пройди уровни на время в режиме Speed Rush.', task: 'quest_task_rush|Пройти {goal} раундов в Speed Rush', stages: [s(10, 75, 150), s(20, 200, 400), s(30, 500, 1000)] },
  { id: 'tower_height', icon: '🏢', key: 'q_tower', title: 'НЕОНОВЫЙ АРХИТЕКТОР', desc: 'Строй самую высокую башню в Neon Stacker.', task: 'quest_task_tower|Построить башню из {goal} блоков', stages: [s(10, 50, 100), s(25, 125, 250), s(50, 300, 600), s(75, 600, 1200)] },
  { id: 'ninja_combo', icon: '⚔️', key: 'q_ninja', title: 'МАСТЕР КАТАНЫ', desc: 'Делай безумные комбо в Neon Ninja.', task: 'quest_task_ninja|Сделать комбо x{goal} в Neon Ninja', stages: [s(20, 50, 100), s(40, 150, 300), s(60, 400, 800)] },
  { id: 'sparks_farm', icon: '🧠', key: 'q_sparks', title: 'ГЕНЕРАТОР ИДЕЙ', desc: 'Накопи искры на балансе в Brain Clicker.', task: 'quest_task_sparks|Накопить {goal} искр в Brain Clicker', stages: [s(10000, 50, 100), s(50000, 250, 500), s(100000, 750, 1500)] },
  { id: 'invite_friends', icon: '🤝', key: 'q_invite', title: 'АМБАССАДОР', desc: 'Приглашай друзей по своей ссылке.', task: 'quest_task_invite|Пригласить {goal} друзей', stages: [s(1, 100, 200), s(5, 250, 500), s(10, 500, 1000), s(25, 1250, 2500)] },
];

export default function Quests() {
  const { t } = useI18n();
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
      toast(t('quest_reward_got', '🎉 Награда получена!'));
      qc.invalidateQueries({ queryKey: ['quest_progress'] });
    } catch { /* toast already shown */ }
  }

  const claimed = progress.data?.claimed ?? p?.claimed_quests ?? {};
  const values = progress.data?.values ?? {};

  return (
    <Page name="quests" tab="quests">
      <main id="main-content" className="ready">
        <div className="header-top">
          <div className="page-title">{t('quests_title', 'КВЕСТЫ')}</div>
          <div className="balances">
            <div className="balance-pill b-coin">⏳ <span>{fmt(p?.coins ?? 0)}</span></div>
            <div className="balance-pill b-exp">⭐ <span>{fmt(p?.exp ?? 0)}</span></div>
          </div>
        </div>

        <div className="shop-banner" onClick={() => navigate('/shop')}>
          <div className="sb-left">
            <div className="sb-icon">🛍️</div>
            <div>
              <div className="sb-title">{t('quests_shop_title', 'МАГАЗИН')}</div>
              <div className="sb-desc">{t('quests_shop_desc', 'Трать коины на бусты')}</div>
            </div>
          </div>
          <div className="sb-arrow">▶</div>
        </div>

        <div className="quest-list">
          {!progress.data && <div className="wt-empty">{t('loading', 'ЗАГРУЗКА...')}</div>}
          {progress.data && QUESTS.map((q) => {
            const done = claimed[q.id] ?? 0;
            const finished = done >= q.stages.length;
            const stage = q.stages[finished ? q.stages.length - 1 : done];
            const val = values[q.id] ?? 0;
            const canClaim = !finished && val >= stage.goal;
            const [taskKey, taskFb] = q.task.split('|');
            return (
              <div key={q.id} className={`quest-card${finished ? ' completed' : ''}`}>
                <div className="q-header">
                  <div className="q-icon">{q.icon}</div>
                  <div className="q-info">
                    <div className="q-title">{t(`${q.key}_title`, q.title)}</div>
                    <div className="q-desc">{t(`${q.key}_desc`, q.desc)}</div>
                  </div>
                </div>
                {!finished && (
                  <div className="q-current-task">
                    <span className="q-task-label">{t('quest_task_prefix', 'ТЕКУЩЕЕ ЗАДАНИЕ:')}</span>{' '}
                    <span>{t(taskKey, taskFb, { goal: stage.goal })}</span>
                  </div>
                )}
                <div className="q-stages">
                  {q.stages.map((_, i) => (
                    <div key={i} className={`stage-dot${i < done ? ' done' : i === done && !finished ? ' active' : ''}`} />
                  ))}
                </div>
                <div className="q-progress-container">
                  {finished ? (
                    <div className="q-progress-bar">
                      <div className="q-progress-fill" style={{ width: '100%', background: 'var(--green)', boxShadow: '0 0 10px rgba(0,255,136,0.5)' }} />
                    </div>
                  ) : (
                    <>
                      <div className="q-progress-text"><span>{t('quest_progress', 'ПРОГРЕСС')}</span> <span>{fmt(val)} / {fmt(stage.goal)}</span></div>
                      <div className="q-progress-bar"><div className="q-progress-fill" style={{ width: `${Math.min(100, (val / stage.goal) * 100)}%` }} /></div>
                    </>
                  )}
                </div>
                <div className="q-footer">
                  <div className="q-rewards">
                    {stage.c > 0 && <div className="reward-tag r-coin">⏳ {stage.c}</div>}
                    {stage.x > 0 && <div className="reward-tag r-exp">⭐ {stage.x}</div>}
                  </div>
                  {finished ? (
                    <div className="q-btn finished">✔️ <span>{t('quest_completed', 'ВЫПОЛНЕНО')}</span></div>
                  ) : (
                    <button className={`q-btn${canClaim ? ' ready' : ''}`} disabled={!canClaim || busy} onClick={() => claim(q.id, done)}>
                      {canClaim ? t('quest_btn_claim', 'ЗАБРАТЬ') : t('quest_btn_progress', 'В ПРОЦЕССЕ')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </Page>
  );
}
