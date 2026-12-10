import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { useI18n } from '../lib/i18n';
import { useEffect, useState } from 'react';
import { Emo, Ico } from '../components/Ico';
import { useAction, usePlayer, wpLevelInfo, WP_SEASON_END } from '../lib/game';
import { rewardIcon, rewardLabel, wpReward } from '../lib/rewards';
import { haptic } from '../lib/telegram';
import { toast } from '../lib/toast';
import { fmt } from '../lib/format';

const VIP_PRICE = 9999;
const LEVELS = Array.from({ length: 30 }, (_, i) => i + 1);
const FLAKES = Array.from({ length: 18 }, (_, i) => i);

export default function WordPass() {
  const { t } = useI18n();
  const { data: p } = usePlayer();
  const { run, busy } = useAction();
  const info = wpLevelInfo(p?.wp_exp ?? 0);
  const vip = !!p?.wp_vip;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(id); }, []);
  const leftMs = Math.max(0, WP_SEASON_END - now);
  const over = leftMs === 0;
  const days = Math.floor(leftMs / 86_400_000);
  const hours = Math.floor((leftMs % 86_400_000) / 3_600_000);

  async function buyVip() {
    if (!p || busy || vip) return;
    if (p.coins < VIP_PRICE) { haptic.error(); toast(t('err_not_enough_coins', 'Не хватает TIME'), 'error'); return; }
    haptic.tap();
    try { await run('wp_buy_vip'); haptic.success(); } catch { /* toast shown */ }
  }

  async function claim(level: number, track: 'free' | 'vip') {
    if (busy || over) return;
    haptic.tap();
    try {
      const r = await run<{ rewardType: string; amount: number }>('wp_claim', { p_level: level, p_track: track });
      haptic.success();
      // EXP and TIME already fly up in the middle of the screen; only items need a note.
      if (r.rewardType !== 'exp' && r.rewardType !== 'coins') toast(`${rewardIcon(r.rewardType)} +${rewardLabel(t, r.rewardType, r.amount)}`);
    } catch { /* toast shown */ }
  }

  return (
    <Page name="wordpass" back="/shop">
      <div className="bg-pattern" />
      <main id="main-content" className="ready">
        <div className="top-header">
          <BackLink to="/shop" k="tab_shop" fb="Магазин" />
          <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--gold)', letterSpacing: 1 }}>
            <span>{fmt(p?.coins ?? 0)}</span> <Ico name="time" />
          </div>
        </div>

        <div className="wp-banner">
          <div className="wp-snow" aria-hidden>{FLAKES.map((i) => <i key={i} />)}</div>
          <div className="wp-winter-ico"><Ico name="snow" /></div>
          <div className="wp-title">WordPass 2027</div>
          <div className="wp-desc">{t('wp_winter_desc', 'Зимний сезон')}</div>
          <div className="wp-timer">
            {over ? t('wp_season_over', 'Сезон завершён') : t('wp_season_left', 'До конца сезона: {d} д {h} ч', { d: days, h: hours })}
          </div>
          <div className="wp-prog-info">
            <span>{t('wp_level_label', 'WP УРОВЕНЬ')} <span>{info.level}</span></span>
            <span>{info.inLevel} / {info.need} EXP</span>
          </div>
          <div className="wp-bar-bg"><div className="wp-bar-fill" style={{ width: `${(info.inLevel / info.need) * 100}%` }} /></div>

          <button className={`buy-vip-btn${vip ? ' active' : ''}`} onClick={buyVip} disabled={busy}>
            {vip ? t('wp_vip_active', 'VIP АКТИВЕН') : (
              <>
                <div className="wt-promo-tag"><Ico name="fire" /> {t('badge_sale', 'АКЦИЯ')}</div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <span>{t('wp_buy_vip_text', 'КУПИТЬ VIP')}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ textDecoration: 'line-through', color: 'rgba(255,255,255,0.75)', fontSize: 12 }}>15000</span>
                    <span style={{ fontSize: 14 }}>{VIP_PRICE} <Ico name="time" /></span>
                  </div>
                </div>
              </>
            )}
          </button>
        </div>

        <div className="track-headers">
          <div className="track-h-free">{t('wp_free_track', 'БЕСПЛАТНО')}</div>
          <div className="track-h-vip">{t('wp_vip_track', 'VIP ПАСС')}</div>
        </div>

        <div className="wp-track">
          {LEVELS.map((lvl) => {
            const r = wpReward(lvl);
            const unlocked = info.level >= lvl;
            const freeClaimed = p?.wp_claimed_free.includes(lvl) ?? false;
            const vipClaimed = p?.wp_claimed_vip.includes(lvl) ?? false;
            const freeCan = unlocked && !freeClaimed && !over;
            const vipCan = unlocked && vip && !vipClaimed && !over;
            const btn = (claimed: boolean, can: boolean, vipSide: boolean) =>
              claimed ? t('wp_claimed_btn', 'ПОЛУЧЕНО')
                : can ? t('wp_claim_btn', 'ЗАБРАТЬ')
                  : vipSide && unlocked && !vip ? 'VIP ONLY' : t('wp_locked_btn', 'БЛОК');
            return (
              <div key={lvl} className={`wp-row${unlocked ? ' unlocked' : ''}${lvl === 30 ? ' lvl-30' : ''}`}>
                <div className={`reward-card${freeCan ? ' can-claim' : ''}${freeClaimed ? ' claimed' : ''}`}>
                  <div className="r-icon"><Emo e={rewardIcon(r.free.kind)} /></div>
                  <div className="r-name">{rewardLabel(t, r.free.kind, r.free.amount)}</div>
                  <button className="r-btn" disabled={!freeCan || busy} onClick={() => claim(lvl, 'free')}>{btn(freeClaimed, freeCan, false)}</button>
                </div>
                <div className="wp-lvl-marker">{lvl}</div>
                <div className={`reward-card vip-side${vipCan ? ' can-claim' : ''}${vipClaimed ? ' claimed' : ''}`}>
                  <div className="r-icon"><Emo e={rewardIcon(r.vip.kind)} /></div>
                  <div className="r-name">{rewardLabel(t, r.vip.kind, r.vip.amount)}</div>
                  <button className="r-btn" disabled={!vipCan || busy} onClick={() => claim(lvl, 'vip')}>{btn(vipClaimed, vipCan, true)}</button>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    </Page>
  );
}
