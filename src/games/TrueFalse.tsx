import { useEffect, useState } from 'react';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { BoostBadge } from '../components/BoostBadge';
import { T, useI18n } from '../lib/i18n';
import { isBoostActive, useAction, useModeProgress, usePlayer, useWords, type WordItem } from '../lib/game';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { noteMistake } from '../lib/mistakes';
import { NoWords } from './common';

const PER_LEVEL = 5;

export default function TrueFalse() {
  const { t } = useI18n();
  const { data: p } = usePlayer();
  const { level, ready } = useModeProgress('tf');
  const [playLevel, setPlayLevel] = useState<number | null>(null);
  const words = useWords(playLevel ?? undefined);
  const { run } = useAction();
  const say = useSpeak();
  const boosted = isBoostActive(p?.boost_exp_until);

  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState<{ word: WordItem; translation: string; isTrue: boolean } | null>(null);
  const [card, setCard] = useState<'' | 'correct' | 'wrong'>('');
  const [locked, setLocked] = useState(false);
  const [passed, setPassed] = useState<number | null>(null);

  useEffect(() => { if (ready && playLevel === null) setPlayLevel(level); }, [ready, level, playLevel]);

  const pool = (words.data ?? []).slice(0, PER_LEVEL);

  useEffect(() => {
    if (pool.length < 2 || idx >= pool.length) return;
    const word = pool[idx];
    const other = pool[(idx + 1) % pool.length];
    // 50% of the time show another word's translation.
    const fake = Math.random() > 0.5 && other.native !== word.native;
    setShown({ word, translation: fake ? other.native : word.native, isTrue: !fake });
    setCard('');
    setLocked(false);
  }, [words.data, idx]); // eslint-disable-line react-hooks/exhaustive-deps

  async function choose(answer: boolean) {
    if (locked || !shown) return;
    setLocked(true);
    if (answer === shown.isTrue) {
      haptic.tap();
      setCard('correct');
      const next = idx + 1;
      setTimeout(async () => {
        if (next >= pool.length) {
          try {
            const r = await run<{ exp: number }>('finish_level', { p_mode: 'tf', p_level: playLevel });
            haptic.success();
            setPassed(r.exp);
            setTimeout(() => { setPassed(null); setIdx(0); setPlayLevel(playLevel! + 1); }, 1200);
          } catch { setLocked(false); }
        } else {
          setIdx(next);
        }
      }, 600);
    } else {
      haptic.error();
      noteMistake(shown.word.item_id);
      setCard('wrong');
      setTimeout(() => { setCard(''); setLocked(false); }, 500);
    }
  }

  const shownLevel = playLevel ?? level;
  const progress = passed !== null ? PER_LEVEL : idx;

  return (
    <Page name="true" back="/play">
      <div className="bg-pattern" />
      <main id="main-content" className="ready">
        <div className="top-header"><BackLink to="/play" k="back_to_modes" /></div>
        <BoostBadge until={p?.boost_exp_until} />

        <div className="progress-section">
          <div className="lvl-info"><span>LVL {shownLevel}</span><span>{progress} / {PER_LEVEL}</span></div>
          <div className="bar-bg"><div className={`bar-fill${boosted ? ' boosted' : ''}`} style={{ width: `${(progress / PER_LEVEL) * 100}%` }} /></div>
        </div>

        <div className={`tf-card${passed !== null ? ' correct' : card ? ` ${card}` : ''}`}>
          <div className="tf-question">{t('tf_question', 'ВЕРНЫЙ ПЕРЕВОД?')}</div>
          {passed !== null ? (
            <T as="div" className="tf-word" k="level_passed" fb="УРОВЕНЬ <br><span>ПРОЙДЕН!</span>" />
          ) : words.isSuccess && pool.length < 2 ? (
            <NoWords />
          ) : words.isError ? (
            <NoWords error />
          ) : (
            <div className="tf-word" onClick={() => shown && say(shown.word.target)}>
              {shown ? <>{shown.word.target} <br /><span>—</span><br /> {shown.translation}</> : t('loading_word', 'Загрузка...')}
            </div>
          )}
        </div>

        <div className="tf-buttons">
          <button className="btn-tf btn-true" onClick={() => choose(true)}>
            <span className="icon">✅</span> <span>{t('tf_true', 'ПРАВДА')}</span>
          </button>
          <button className="btn-tf btn-false" onClick={() => choose(false)}>
            <span className="icon">❌</span> <span>{t('tf_false', 'ЛОЖЬ')}</span>
          </button>
        </div>
      </main>
      <div className={`floating-exp${passed !== null ? ' show' : ''}${boosted ? ' boosted' : ''}`}>+{passed ?? 5} {t('exp_word', 'ОПЫТ')}</div>
    </Page>
  );
}
