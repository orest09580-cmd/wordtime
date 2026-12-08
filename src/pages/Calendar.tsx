import { useState } from 'react';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { useAction, usePlayer } from '../lib/game';
import { rewardIcon } from '../lib/rewards';
import { haptic } from '../lib/telegram';

// Same rotation as claim_calendar on the server; days follow UTC like the server does.
function dayConfig(day: number) {
  if (day === 7) return { kind: 'case_normal', icon: '📦', key: 'case_normal', isCase: true };
  if (day === 14 || day === 21) return { kind: 'case_stylish', icon: '🧰', key: 'case_stylish', isCase: true };
  if (day === 28 || day === 30 || day === 31) return { kind: 'case_premium', icon: '💎', key: 'case_premium', isCase: true };
  const rot = day % 3;
  if (rot === 1) return { kind: 'exp', icon: '⭐', key: 'reward_exp', isCase: false };
  if (rot === 2) return { kind: 'coins', icon: '⏳', key: 'reward_time', isCase: false };
  return { kind: 'sparks', icon: '🧠', key: 'reward_sparks', isCase: false };
}
const FALLBACK: Record<string, string> = {
  case_normal: 'ОБЫЧНЫЙ КЕЙС', case_stylish: 'СТИЛЬНЫЙ КЕЙС', case_premium: 'ПРЕМИУМ КЕЙС',
  reward_exp: 'ОПЫТ', reward_time: 'TIME', reward_sparks: 'ИСКРЫ',
};

export default function Calendar() {
  const { t } = useI18n();
  const { data: p } = usePlayer();
  const { run, busy } = useAction();
  const [reward, setReward] = useState<{ icon: string; title: string; amount: string } | null>(null);

  const now = new Date();
  const today = now.getUTCDate();
  const monthKey = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}`;
  const daysInMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const claimed = p?.calendar_month === monthKey ? p.calendar_claimed : [];

  async function claimToday() {
    if (busy) return;
    haptic.tap();
    try {
      const r = await run<{ rewardType: string; amount: number }>('claim_calendar');
      haptic.success();
      const isCase = r.rewardType.startsWith('case_');
      const key = isCase ? r.rewardType : r.rewardType === 'exp' ? 'reward_exp' : r.rewardType === 'coins' ? 'reward_time' : 'reward_sparks';
      setReward({
        icon: rewardIcon(r.rewardType),
        title: t(key, FALLBACK[key]),
        amount: isCase ? t('calendar_case_added', '+1 В ИНВЕНТАРЬ') : `+${r.amount}`,
      });
    } catch { /* toast shown */ }
  }

  return (
    <Page name="calendar" back="/profile">
      <main id="main-content" className="ready">
        <div className="top-header"><BackLink to="/profile" k="back_to_profile" fb="К ПРОФИЛЮ" /></div>
        <div className="header-title">
          <div className="page-title">{t('calendar_title', 'ЕЖЕДНЕВНЫЕ НАГРАДЫ')}</div>
          <div className="page-desc">{t('calendar_desc', 'Забирай призы каждый день!')}</div>
        </div>

        <div className="calendar-grid">
          {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((day) => {
            const c = dayConfig(day);
            const name = t(c.key, FALLBACK[c.key]);
            const got = claimed.includes(day);
            let status = 'locked';
            let label = name;
            if (day < today) { status = got ? 'claimed' : 'missed'; label = got ? t('status_claimed', 'ПОЛУЧЕНО') : t('status_missed', 'ПРОПУЩЕНО'); }
            else if (day === today) { status = got ? 'claimed' : 'today'; label = got ? t('status_claimed', 'ПОЛУЧЕНО') : busy ? '...' : t('btn_claim', 'ЗАБРАТЬ'); }
            return (
              <div key={day} className={`day-card ${status}${c.isCase ? ' case-day' : ''}`} onClick={status === 'today' ? claimToday : undefined}>
                <div className="day-num">{t('day_word', 'ДЕНЬ')} {day}</div>
                <div className="day-icon">{c.icon}</div>
                <div className="day-reward">{label}</div>
              </div>
            );
          })}
        </div>
      </main>

      <div className={`reward-overlay${reward ? ' show' : ''}`}>
        <div className="reward-card">
          <div className="r-icon">{reward?.icon ?? '🎁'}</div>
          <div className="r-title">{reward?.title}</div>
          <div className="r-amount">{reward?.amount}</div>
          <button className="r-btn" onClick={() => { haptic.tap(); setReward(null); }}>{t('btn_great', 'ОТЛИЧНО')}</button>
        </div>
      </div>
    </Page>
  );
}
