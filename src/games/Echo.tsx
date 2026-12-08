import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { useI18n, T } from '../lib/i18n';
import { isBoostActive, useAction, useModeProgress, usePlayer, useWords, type WordItem } from '../lib/game';
import { useBoostTimer } from '../components/useBoost';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { NoWords, shuffle } from './common';

export default function Echo() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { data: p } = usePlayer();
  const { level, ready } = useModeProgress('echo');
  const [playLevel, setPlayLevel] = useState<number | null>(null);
  const words = useWords(playLevel ?? (ready ? level : undefined));
  const { run } = useAction();
  const say = useSpeak();
  const boostLeft = useBoostTimer(p?.boost_exp_until);
  const boosted = isBoostActive(p?.boost_exp_until);

  const [started, setStarted] = useState(false);
  const [pool, setPool] = useState<WordItem[]>([]);
  const [left, setLeft] = useState<WordItem[]>([]);
  const [target, setTarget] = useState<WordItem | null>(null);
  const [options, setOptions] = useState<WordItem[]>([]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [shownTranslation, setShownTranslation] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && playLevel === null) setPlayLevel(level);
  }, [ready, level, playLevel]);

  useEffect(() => {
    const w = (words.data ?? []).slice(0, 5);
    setPool(w);
    setLeft(w);
  }, [words.data]);

  function nextRound(remaining: WordItem[]) {
    setShownTranslation(null);
    setMarks({});
    if (!remaining.length) { void complete(); return; }
    const tw = remaining[Math.floor(Math.random() * remaining.length)];
    const distractors = shuffle(pool.filter((w) => w.target !== tw.target)).slice(0, 3);
    setTarget(tw);
    setOptions(shuffle([tw, ...distractors]));
    setTimeout(() => say(tw.target), 600);
  }

  async function complete() {
    try {
      const r = await run<{ exp: number }>('finish_level', { p_mode: 'echo', p_level: playLevel });
      haptic.success();
      setDone(r.exp);
    } catch { /* toast shown */ }
  }

  function choose(o: WordItem) {
    if (busy || !target) return;
    setBusy(true);
    if (o.item_id === target.item_id) {
      haptic.tap();
      setMarks({ [o.item_id]: 'correct' });
      setShownTranslation(target.native);
      const rest = left.filter((w) => w.item_id !== target.item_id);
      setLeft(rest);
      setTimeout(() => { setBusy(false); nextRound(rest); }, 1200);
    } else {
      haptic.error();
      setMarks({ [o.item_id]: 'wrong' });
      setTimeout(() => { setBusy(false); nextRound(left); }, 800);
    }
  }

  function nextLevel() {
    haptic.tap();
    setDone(null);
    setStarted(false);
    setTarget(null);
    setPlayLevel(null);
    qc.invalidateQueries({ queryKey: ['progress'] });
  }

  const total = pool.length || 5;
  const canStart = pool.length >= 2;

  return (
    <Page name="echo" back="/play">
      <main id="main-content" className="ready">
        <div className="game-header">
          <div className="header-left">
            <a className="back-btn" onClick={() => navigate('/play')}>
              <span style={{ fontSize: 12 }}>◀</span> <span>{t('btn_to_modes', 'К РЕЖИМАМ')}</span>
            </a>
            <div className={`boost-badge${boostLeft ? '' : ' hidden'}`}><span>⚡</span> <b>{boostLeft ?? '00:00'}</b></div>
          </div>
          <div className="level-badge"><span>{t('echo_level_title', 'УРОВЕНЬ')}</span> <span>{playLevel ?? level}</span></div>
        </div>

        <div className="prog-container">
          <div className="prog-bar"><div className={`prog-fill${boosted ? ' boosted' : ''}`} style={{ width: `${((total - left.length) / total) * 100}%` }} /></div>
        </div>

        <div className="echo-zone">
          <div className="echo-btn" onClick={() => target && say(target.target)}>🔊</div>
          <div className="echo-hint">{t('echo_hint', 'НАЖМИ, ЧТОБЫ УСЛЫШАТЬ')}</div>
          <div className={`word-translation${shownTranslation ? ' show' : ''}`}>
            <span>{t('echo_trans_label', 'ПЕРЕВОД')}</span>{shownTranslation}
          </div>
        </div>

        <div className="options-grid">
          {options.map((o) => (
            <div key={o.item_id} className={`opt-card${marks[o.item_id] ? ` ${marks[o.item_id]}` : ''}`} onClick={() => choose(o)}>{o.target}</div>
          ))}
        </div>
      </main>

      <div className={`overlay${!started ? ' show' : ''}`}>
        <div className="modal-card">
          <div className="mod-title">NEON ECHO</div>
          <div className="rule-grid">
            <div className="rule-item"><div className="rule-icon">🔊</div><T as="div" className="rule-text" k="echo_rule1_any" fb="Слушай произношение слова." /></div>
            <div className="rule-item"><div className="rule-icon">👁️</div><T as="div" className="rule-text" k="echo_rule2" fb="Найди <span>УСЛЫШАННОЕ СЛОВО</span> среди карточек." /></div>
            <div className="rule-item"><div className="rule-icon">🎓</div><T as="div" className="rule-text" k="echo_rule3" fb="Угадай 5 слов для прохождения и получи <span>ОПЫТ</span>." /></div>
          </div>
          {words.isSuccess && !canStart && <NoWords />}
          {words.isError && <NoWords error />}
          {!words.isSuccess && !words.isError && <div className="loader" style={{ display: 'block' }} />}
          {canStart && (
            <button className="mod-btn" onClick={() => { haptic.tap(); setStarted(true); nextRound(left); }}>
              {t('btn_start_game', 'ПОГНАЛИ!')}
            </button>
          )}
        </div>
      </div>

      <div className={`overlay${done !== null ? ' show' : ''}`}>
        <div className="modal-card">
          <div className="mod-title">{t('echo_level_passed', 'УРОВЕНЬ ПРОЙДЕН!')}</div>
          <div style={{ fontSize: 40, margin: '15px 0', textShadow: '0 0 20px rgba(255,255,255,0.4)' }}>🎉</div>
          <div style={{ color: 'var(--gold)', fontSize: 16, fontWeight: 900, marginBottom: 25 }}>
            +{done ?? 5} ⭐ <span>{t('echo_exp_added', 'ОПЫТА')}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <button className="mod-btn" onClick={nextLevel}>{t('btn_next_level', 'СЛЕДУЮЩИЙ УРОВЕНЬ')}</button>
            <button className="mod-btn mod-btn-outline" onClick={() => navigate('/play')}>{t('btn_to_modes', 'К РЕЖИМАМ')}</button>
          </div>
        </div>
      </div>
    </Page>
  );
}
