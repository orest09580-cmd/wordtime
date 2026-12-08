import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Page } from '../components/Page';
import { useI18n } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { useAction } from '../lib/game';
import { haptic } from '../lib/telegram';

// "Second Pulse" event. The server keeps the state; taps are sent in small batches.
const CLICK_PRICES = [0, 100, 300, 600, 1000, 1500, 2500, 4000, 6000, 9000];
const ENERGY_PRICES = [0, 500, 1000, 2000, 4000];
const AUTO_PRICES = [200, 500, 1000, 2000, 3500, 5000, 7500, 10000, 15000, 20000];
const AUTO_RATES = [0, 1, 2, 4, 7, 10, 15, 20, 30, 40, 50];
const REWARDS = [
  { price: 500, name: '100 COINS', icon: '🪙' },
  { price: 1500, name: 'КЕЙС NORMAL', icon: '📦' },
  { price: 3000, name: '250 COINS', icon: '🪙' },
  { price: 5000, name: 'КЕЙС STYLISH', icon: '🎒' },
  { price: 8000, name: '500 COINS', icon: '🪙' },
  { price: 12000, name: 'БУСТ x2 ОПЫТ', icon: '⚡' },
  { price: 18000, name: '750 COINS', icon: '🪙' },
  { price: 25000, name: 'КЕЙС PREMIUM', icon: '💎' },
  { price: 35000, name: '1000 COINS', icon: '🪙' },
  { price: 50000, name: 'ФЕРМА V2', icon: '🏭' },
];
const EVENT_END = new Date('2026-05-15T21:08:00Z').getTime();

interface EvState { pulse: number; energy: number; clickLvl: number; energyLvl: number; autoLvl: number; lastCollect: number; rewardLvl: number }
type Drop = { id: number; x: number; y: number; v: number };

function timerText(done: string) {
  const diff = EVENT_END - Date.now();
  if (diff <= 0) return done;
  const d = Math.floor(diff / 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d}Д ${pad(Math.floor((diff % 86_400_000) / 3_600_000))}:${pad(Math.floor((diff % 3_600_000) / 60_000))}:${pad(Math.floor((diff % 60_000) / 1000))}`;
}

export default function Event() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { run, busy } = useAction();
  const [s, setS] = useState<EvState | null>(null);
  const [tab, setTab] = useState<'clicker' | 'upgrades' | 'rewards'>('clicker');
  const [intro, setIntro] = useState(!localStorage.getItem('ev_intro_seen'));
  const [drops, setDrops] = useState<Drop[]>([]);
  const [press, setPress] = useState(false);
  const [, tick] = useState(0);
  const pendingTaps = useRef(0);
  const heartRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => setS(await rpc<EvState>('event_state')), []);
  useEffect(() => { void load(); }, [load]);

  // Energy regenerates 1/s; the timer and flask are redrawn every second.
  useEffect(() => {
    const id = setInterval(() => {
      setS((cur) => (cur && cur.energy < cur.energyLvl * 100 ? { ...cur, energy: cur.energy + 1 } : cur));
      tick((n) => n + 1);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const flush = useCallback(async () => {
    const taps = pendingTaps.current;
    if (!taps) return;
    pendingTaps.current = 0;
    try {
      const res = await rpc<EvState>('event_tap', { p_taps: taps });
      // Keep taps made while the request was in flight.
      setS((cur) => {
        if (!cur) return res;
        const extra = pendingTaps.current * res.clickLvl;
        return { ...res, pulse: res.pulse + extra, energy: Math.max(0, res.energy - extra) };
      });
    } catch { /* next flush or reload will resync */ }
  }, []);

  useEffect(() => {
    const id = setInterval(flush, 1500);
    return () => { clearInterval(id); void flush(); };
  }, [flush]);

  function tap(x: number, y: number) {
    if (!s || s.energy < s.clickLvl) return;
    haptic.tap();
    setPress(true);
    setTimeout(() => setPress(false), 80);
    pendingTaps.current += 1;
    setS({ ...s, energy: s.energy - s.clickLvl, pulse: s.pulse + s.clickLvl });
    const rect = heartRef.current?.getBoundingClientRect();
    const drop = { id: Math.random(), x: x - (rect?.left ?? 0) + (Math.random() * 20 - 10), y: y - (rect?.top ?? 0) - 20, v: s.clickLvl };
    setDrops((d) => [...d, drop]);
    setTimeout(() => setDrops((d) => d.filter((i) => i.id !== drop.id)), 800);
  }

  async function action(fn: string, args: Record<string, unknown> = {}) {
    if (busy) return;
    await flush();
    try {
      const res = await run<Record<string, unknown>>(fn, args);
      haptic.success();
      setS((res.event as EvState) ?? (res as unknown as EvState));
    } catch { void load(); }
  }

  if (!s) return <Page name="event" back="/"><main id="event-main" className="ready" /></Page>;

  const maxEnergy = s.energyLvl * 100;
  const rate = AUTO_RATES[s.autoLvl];
  const cap = rate * 60;
  const flask = Math.min(Math.floor(((Date.now() / 1000 - s.lastCollect) / 60) * rate), cap);
  const completed = s.rewardLvl >= REWARDS.length;
  const lvlText = (l: number, max: number) => t('ev_level_of', 'УРОВЕНЬ {l} / {max}', { l, max });
  const upg = (kind: string, lvl: number, max: number, prices: number[]) => {
    const isMax = lvl >= max;
    return (
      <button className={`upg-btn${isMax ? ' max' : ''}`} disabled={isMax || busy} onClick={() => action('event_upgrade', { p_kind: kind })}>
        {isMax ? 'MAX' : prices[lvl]}
      </button>
    );
  };

  return (
    <Page name="event" back="/">
      <div className="bg-pattern" />

      <div className={`overlay${intro ? ' show' : ''}`}>
        <div className="modal-card">
          <div className="mod-icon">🩸</div>
          <div className="mod-title">{t('ev_intro_title', 'ВТОРОЙ ПУЛЬС')}</div>
          <div className="mod-text" dangerouslySetInnerHTML={{ __html: t('ev_intro_text', 'Участвуй в глобальном ивенте и получи эксклюзивную <span>ФЕРМУ V2</span>, коины и кейсы!<br><br>Добывай пульс, улучшай энергоблок и забирай награды.').replace(/<(?!\/?(span|br)\b)[^>]*>/g, '') }} />
          <button className="mod-btn" onClick={() => { haptic.tap(); localStorage.setItem('ev_intro_seen', 'true'); setIntro(false); }}>{t('btn_lets_go', 'ПОГНАЛИ')}</button>
        </div>
      </div>

      <div className={`overlay${completed ? ' show' : ''}`}>
        <div className="modal-card">
          <div className="mod-icon">👑</div>
          <div className="mod-title">{t('ev_comp_title', 'ИВЕНТ ПРОЙДЕН')}</div>
          <div className="mod-text">{t('ev_comp_text', 'Ты забрал все награды и доказал, что достоин звания Свободного Человека. Возвращайся к основным режимам!')}</div>
          <button className="mod-btn" onClick={() => navigate('/')}>{t('btn_to_main', 'НА ГЛАВНУЮ')}</button>
        </div>
      </div>

      {!completed && (
        <>
          <main id="event-main" className="ready">
            <div className="header">
              <a className="back-btn" onClick={() => navigate('/')}>◀ <span>{t('btn_home', 'НА ГЛАВНУЮ')}</span></a>
              <div className="timer-badge tabular">{timerText(t('ev_finished', 'ЗАВЕРШЕНО'))}</div>
            </div>

            <div className="balance-container">
              <div className="balance-label">{t('ev_pulse_balance', 'БАЛАНС ПУЛЬСА')}</div>
              <div className="balance-val tabular">{s.pulse}</div>
              <div className="stats-hud tabular">
                <div className="stat-item"><span className="icon">⚡</span> <span>{t('ev_stat_power', 'СИЛА:')}</span> <b>{s.clickLvl}</b></div>
                <div className="stat-item">
                  <span className="icon">🧪</span> <span>{t('ev_stat_auto', 'СИНТЕЗ:')}</span> <b>{rate}</b>
                  <span style={{ textTransform: 'lowercase', fontSize: 9, opacity: 0.7 }}>/{t('min_short', 'мин')}</span>
                </div>
              </div>
            </div>

            <div className="tab-content">
              <div className={`view${tab === 'clicker' ? ' active' : ''}`}>
                <div className="clicker-view">
                  <div className="heart-container" ref={heartRef}>
                    <div className="heart-glow" />
                    <div
                      className="heart-btn"
                      style={{ transform: press ? 'scale(0.9)' : 'scale(1)' }}
                      onTouchStart={(e) => { e.preventDefault(); if (e.touches.length > 1) return; tap(e.touches[0].clientX, e.touches[0].clientY); }}
                      onMouseDown={(e) => tap(e.clientX, e.clientY)}
                    />
                    {drops.map((d) => (
                      <div key={d.id} className="floating-text tabular" style={{ left: d.x, top: d.y }}>+{d.v}</div>
                    ))}
                  </div>
                  <div className="energy-wrapper tabular">
                    <div className="energy-text">
                      <span>{t('ev_energy_label', 'ЭНЕРГИЯ')}</span>
                      <span className="en-val"><span>{s.energy}</span> / <span>{maxEnergy}</span></span>
                    </div>
                    <div className="energy-bar"><div className="energy-fill" style={{ width: `${(s.energy / maxEnergy) * 100}%` }} /></div>
                  </div>
                </div>
              </div>

              <div className={`view${tab === 'upgrades' ? ' active' : ''}`}>
                <div className="flask-container tabular">
                  <div className="flask-left">
                    <div className="flask-title">{t('ev_flask_title', 'СИНТЕЗАТОР')}</div>
                    <div className="flask-stats">
                      <span style={{ color: '#fff', display: 'inline-block', width: '3ch', textAlign: 'right' }}>{Math.max(0, flask)}</span> <span>/ <span>{cap}</span></span>
                    </div>
                    <button className="flask-btn" disabled={flask <= 0 || busy} onClick={() => action('event_collect')}>{t('ev_btn_collect', 'СОБРАТЬ')}</button>
                  </div>
                  <div className="flask-visual"><div className="flask-liquid" style={{ height: `${cap ? (Math.max(0, flask) / cap) * 100 : 0}%` }} /></div>
                </div>

                <div className="upg-card tabular">
                  <div className="upg-icon">⚡</div>
                  <div className="upg-info">
                    <div className="upg-title">{t('ev_upg_click', 'СИЛА ПУЛЬСА')}</div>
                    <div className="upg-lvl">{lvlText(s.clickLvl, 10)}</div>
                    <div className="upg-desc">{t('ev_upg_click_desc', 'Увеличивает добычу за одно касание.')}</div>
                  </div>
                  {upg('click', s.clickLvl, 10, CLICK_PRICES)}
                </div>
                <div className="upg-card tabular">
                  <div className="upg-icon">🔋</div>
                  <div className="upg-info">
                    <div className="upg-title">{t('ev_upg_en', 'ЭНЕРГОБЛОК')}</div>
                    <div className="upg-lvl">{lvlText(s.energyLvl, 5)}</div>
                    <div className="upg-desc">{t('ev_upg_en_desc', 'Увеличивает максимальный запас энергии.')}</div>
                  </div>
                  {upg('energy', s.energyLvl, 5, ENERGY_PRICES)}
                </div>
                <div className="upg-card tabular">
                  <div className="upg-icon">🧪</div>
                  <div className="upg-info">
                    <div className="upg-title">{t('ev_upg_auto', 'АПГРЕЙД СИНТЕЗА')}</div>
                    <div className="upg-lvl">{lvlText(s.autoLvl, 10)}</div>
                    <div className="upg-desc">{t('ev_upg_auto_desc', 'Автоматически добывает пульс каждую минуту.')}</div>
                  </div>
                  {upg('auto', s.autoLvl, 10, AUTO_PRICES)}
                </div>
              </div>

              <div className={`view tabular${tab === 'rewards' ? ' active' : ''}`}>
                <div className="rewards-list">
                  {REWARDS.map((r, i) => {
                    const got = i < s.rewardLvl;
                    const current = i === s.rewardLvl;
                    return (
                      <div key={i} className={`reward-item${got ? ' unlocked' : current ? ' current' : ''}`}>
                        <div className="rw-node">{r.icon}</div>
                        <div className="rw-content">
                          <div className="rw-info">
                            <h4>{t(`ev_reward_${i + 1}`, r.name)}</h4>
                            <p>{t('ev_level', 'УРОВЕНЬ')} {i + 1}</p>
                          </div>
                          {got ? <div className="rw-price">✔ {t('status_claimed', 'ПОЛУЧЕНО')}</div>
                            : current ? (
                              <button className="rw-btn" disabled={busy || s.pulse < r.price} onClick={() => action('event_claim', { p_index: i })}>
                                {r.price} {t('ev_pulse_unit', 'ПУЛЬСА')}
                              </button>
                            ) : (
                              <div className="rw-price" style={{ color: '#777', background: 'rgba(255,255,255,0.05)', borderColor: 'rgba(255,255,255,0.05)' }}>
                                {r.price} {t('ev_pulse_unit', 'ПУЛЬСА')}
                              </div>
                            )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </main>

          <div className="event-nav">
            {(['clicker', 'upgrades', 'rewards'] as const).map((id) => (
              <button key={id} className={`nav-btn${tab === id ? ' active' : ''}`} onClick={() => { haptic.tap(); setTab(id); }}>
                {id === 'clicker' ? t('ev_tab_farm', 'ФАРМ') : id === 'upgrades' ? t('ev_tab_upg', 'АПГРЕЙДЫ') : t('ev_tab_rew', 'НАГРАДЫ')}
              </button>
            ))}
          </div>
        </>
      )}
    </Page>
  );
}
