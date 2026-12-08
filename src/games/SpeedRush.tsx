import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { BoostBadge } from '../components/BoostBadge';
import { useI18n } from '../lib/i18n';
import { isBoostActive, useAction, useModeProgress, usePlayer, useWords, type WordItem } from '../lib/game';
import { haptic } from '../lib/telegram';
import { noteMistake } from '../lib/mistakes';
import { shuffle } from './common';

const ROUND_SEC = 60;
const PASS_SCORE = 400;

type Phase = 'start' | 'play' | 'end';
type Result = { exp: number; passed: boolean } | null;

export default function SpeedRush() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: p } = usePlayer();
  const { level: round, ready } = useModeProgress('rush');
  const words = useWords(ready ? (round - 1) * 5 + 1 : undefined, ready ? round * 5 : undefined);
  const { run, busy } = useAction();

  const [phase, setPhase] = useState<Phase>('start');
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [maxCombo, setMaxCombo] = useState(1);
  const [time, setTime] = useState(ROUND_SEC);
  const [task, setTask] = useState<{ word: WordItem; options: WordItem[] } | null>(null);
  const [marks, setMarks] = useState<Record<string, 'correct' | 'wrong'>>({});
  const [pulse, setPulse] = useState(false);
  const [result, setResult] = useState<Result>(null);
  const deck = useRef<WordItem[]>([]);
  const locked = useRef(false);
  const stats = useRef({ score: 0, maxCombo: 1 });
  const boosted = isBoostActive(p?.boost_exp_until);
  const pool = words.data ?? [];

  const nextTask = useCallback(() => {
    const all = words.data ?? [];
    if (all.length < 4) return;
    if (!deck.current.length) deck.current = [...all];
    const word = deck.current[Math.floor(Math.random() * deck.current.length)];
    const others = shuffle(all.filter((w) => w.item_id !== word.item_id && w.native !== word.native)).slice(0, 3);
    setTask({ word, options: shuffle([word, ...others]) });
    setMarks({});
    locked.current = false;
  }, [words.data]);

  const finish = useCallback(async () => {
    setPhase('end');
    haptic.error();
    const { score: s, maxCombo: mc } = stats.current;
    try {
      const r = await run<{ exp: number; passed: boolean }>('finish_rush', { p_score: s, p_max_combo: mc });
      setResult(r);
    } catch {
      setResult({ exp: 0, passed: s >= PASS_SCORE });
    }
  }, [run]);

  useEffect(() => {
    if (phase !== 'play') return;
    const id = setInterval(() => setTime((x) => x - 1), 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => { if (phase === 'play' && time <= 0) void finish(); }, [time, phase, finish]);

  function start() {
    haptic.tap();
    deck.current = [...pool];
    stats.current = { score: 0, maxCombo: 1 };
    setScore(0); setCombo(1); setMaxCombo(1); setTime(ROUND_SEC); setResult(null);
    setPhase('play');
    nextTask();
  }

  function answer(opt: WordItem) {
    if (phase !== 'play' || locked.current || !task) return;
    locked.current = true;
    if (opt.item_id === task.word.item_id) {
      haptic.tap();
      setMarks({ [opt.item_id]: 'correct' });
      deck.current = deck.current.filter((w) => w.item_id !== opt.item_id);
      const s = score + 10 * combo;
      const c = combo + 1;
      stats.current = { score: s, maxCombo: Math.max(stats.current.maxCombo, c) };
      setScore(s); setCombo(c); setMaxCombo(stats.current.maxCombo);
      setPulse(true); setTimeout(() => setPulse(false), 150);
      setTimeout(nextTask, 300);
    } else {
      haptic.error();
      noteMistake(task?.word.item_id);
      setMarks({ [opt.item_id]: 'wrong' });
      setCombo(1);
      setTime((x) => Math.max(0, x - 2));
      setTimeout(() => { setMarks({}); locked.current = false; }, 400);
    }
  }

  function again() {
    haptic.tap();
    setPhase('start');
    qc.invalidateQueries({ queryKey: ['progress'] });
  }

  const comboColor = combo >= 10 ? 'var(--red)' : combo >= 5 ? 'var(--green)' : 'var(--gold-light)';
  const passed = result?.passed ?? score >= PASS_SCORE;

  return (
    <Page name="speed-rush" back="/play">
      <div className="bg-pattern" />
      <main id="main-content" className="ready" style={{ position: 'relative' }}>
        <div className={`start-screen${phase !== 'start' ? ' hide' : ''}`}>
          <h2 style={{ fontWeight: 900, color: 'var(--orange-text)', marginBottom: 10, fontSize: 30 }}>{t('speed_rush_title', 'SPEED RUSH')}</h2>
          <p style={{ color: 'var(--muted)', fontSize: 15, fontWeight: 700, textAlign: 'center', marginBottom: 32, maxWidth: 260, lineHeight: 1.45 }}>
            {t('speed_rush_desc', 'Находи переводы как можно быстрее!')}
          </p>
          <button className="start-btn" disabled={pool.length < 4} onClick={start}>
            {pool.length < 4 ? (words.isLoading || !ready ? '...' : t('words_empty', 'Слова для этого уровня скоро появятся!')) : t('start_btn', 'СТАРТ')}
          </button>
          <div style={{ marginTop: 20 }}><BackLink to="/play" k="back_to_modes" /></div>
        </div>

        <div className="top-nav">
          <BackLink to="/play" k="back_to_modes" />
          <div className="lvl-badge"><span>{t('rush_round_label', 'РАУНД')}</span> <span>{round}</span></div>
        </div>

        <BoostBadge until={p?.boost_exp_until} />

        <div className="info-panel">
          <div className="stat-box">
            <span className="stat-label">{t('stat_score', 'ОЧКИ')}</span>
            <span className="stat-val">{score}</span>
          </div>
          <div className="stat-box">
            <span className="stat-label">{t('stat_combo', 'КОМБО')}</span>
            <span className={`stat-val${pulse ? ' combo-pulse' : ''}`} style={{ color: comboColor }}>x{combo}</span>
          </div>
          <div className="score-goal-text">{t('rush_score_needed', 'НУЖНО 400 ОЧКОВ')}</div>
        </div>

        <div className="timer-container">
          <div className="time-text">{Math.max(0, time)}s</div>
          <div className="timer-bg"><div className={`timer-fill${time <= 10 ? ' danger' : ''}`} style={{ width: `${(Math.max(0, time) / ROUND_SEC) * 100}%` }} /></div>
        </div>

        <div className="target-card">
          <div className="target-word">{task?.word.target ?? t('loading_word', 'Загрузка...')}</div>
        </div>

        <div className="options-grid">
          {task?.options.map((o) => (
            <div key={o.item_id} className={`option-btn${marks[o.item_id] ? ` ${marks[o.item_id]}` : ''}`} onClick={() => answer(o)}>
              {o.native}
            </div>
          ))}
        </div>
      </main>

      <div className={`end-screen${phase === 'end' ? ' show' : ''}`}>
        <div className={`end-title ${passed ? 'success' : 'fail'}`}>
          {passed ? t('rush_passed', 'РАУНД ПРОЙДЕН!') : t('rush_time_up', 'ВРЕМЯ ВЫШЛО!')}
        </div>
        <div className="end-stats">
          <div className="end-stat"><span>{t('stat_score', 'ОЧКИ')}</span><strong>{score}</strong></div>
          <div className="end-stat"><span>{t('max_combo', 'МАКС. КОМБО')}</span><strong>x{maxCombo}</strong></div>
          <div className="end-stat">
            <span>{t('exp_plus', 'ПОЛУЧЕНО EXP')}</span>
            <strong className={boosted ? 'boosted' : ''} style={{ color: 'var(--gold)' }}>
              {result ? result.exp : '...'}{boosted && result ? ' (x2)' : ''}
            </strong>
          </div>
        </div>
        <button className="end-btn" disabled={busy || !result} onClick={again}>
          {!result ? t('saving', 'СОХРАНЕНИЕ...') : passed ? t('rush_next_round', 'СЛЕДУЮЩИЙ РАУНД') : t('rush_try_again', 'ПОПРОБОВАТЬ СНОВА')}
        </button>
        <button className="end-btn wt-secondary" onClick={() => navigate('/play')}>{t('back_to_modes', 'НАЗАД')}</button>
      </div>
    </Page>
  );
}
