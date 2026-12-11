import { useEffect, useState } from 'react';
import { useAction, useModeProgress, useWords, type WordItem } from '../lib/game';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { noteMistake } from '../lib/mistakes';
import { Ico } from '../components/Ico';
import { RewardChips } from '../components/RewardFx';
import { GameLoader, GameOver, GamePage, GameProgress, KIT_TEXT, useL, useLives } from './kit';

const PER_LEVEL = 5;
const TX = {
  q: { ru: 'Верный перевод?', uk: 'Правильний переклад?' },
  yes: { ru: 'Правда', uk: 'Правда' },
  no: { ru: 'Ложь', uk: 'Брехня' },
  passed: { ru: 'Уровень пройден!', uk: 'Рівень пройдено!' },
  was: { ru: 'Правильно:', uk: 'Правильно:' },
};

export default function TrueFalse() {
  const tx = useL();
  const { level, ready } = useModeProgress('tf');
  const [playLevel, setPlayLevel] = useState<number | null>(null);
  const words = useWords(playLevel ?? undefined);
  const { run } = useAction();
  const say = useSpeak();
  const life = useLives();

  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [shown, setShown] = useState<{ word: WordItem; translation: string; isTrue: boolean } | null>(null);
  const [card, setCard] = useState<'' | 'ok' | 'bad'>('');
  const [locked, setLocked] = useState(false);
  const [passed, setPassed] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [hurt, setHurt] = useState(false);
  const [round, setRound] = useState(0);

  useEffect(() => { if (ready && playLevel === null) setPlayLevel(level); }, [ready, level, playLevel]);

  const pool = (words.data ?? []).slice(0, PER_LEVEL);

  useEffect(() => {
    if (pool.length < 2 || idx >= pool.length) return;
    const word = pool[idx];
    const other = pool[(idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length];
    // 50% of the time show another word's translation.
    const fake = Math.random() > 0.5 && other.native !== word.native;
    setShown({ word, translation: fake ? other.native : word.native, isTrue: !fake });
    setCard('');
    setLocked(false);
  }, [words.data, idx, round]); // eslint-disable-line react-hooks/exhaustive-deps

  function next() {
    const n = idx + 1;
    if (n < pool.length) { setIdx(n); return; }
    void (async () => {
      try {
        const r = await run<{ exp: number }>('finish_level', { p_mode: 'tf', p_level: playLevel });
        haptic.success();
        setPassed(r.exp);
        setTimeout(() => { setPassed(null); setIdx(0); life.reset(); setPlayLevel(playLevel! + 1); }, 1400);
      } catch { setLocked(false); }
    })();
  }

  function choose(answer: boolean) {
    if (locked || !shown || over) return;
    setLocked(true);
    if (answer === shown.isTrue) {
      haptic.success();
      setCard('ok');
      setTimeout(next, 650);
    } else {
      haptic.error();
      noteMistake(shown.word.item_id);
      setCard('bad');
      setHurt(true); setTimeout(() => setHurt(false), 450);
      const dead = life.hit();
      // Show the right translation for a moment, then go on (or end the try).
      setTimeout(() => { if (dead) setOver(true); else next(); }, 1300);
    }
  }

  function retry() { haptic.tap(); setOver(false); life.reset(); setIdx(0); setRound((x) => x + 1); }

  if (!started) {
    return (
      <GamePage id="true">
        <GameLoader id="true" ready={words.isSuccess && pool.length >= 2} onStart={() => setStarted(true)}
          error={words.isError || (words.isSuccess && pool.length < 2) ? <div className="gk-tip">{tx(KIT_TEXT.noWords)}</div> : undefined} />
      </GamePage>
    );
  }

  const progress = passed !== null ? PER_LEVEL : idx;
  return (
    <GamePage id="true" lives={life.lives} className={hurt ? 'gk-hurt' : undefined}>
      <GameProgress label={`LVL ${playLevel ?? level}`} value={progress} max={PER_LEVEL} />
      <div className={`gk-card tf-card${passed !== null ? ' ok' : card ? ` ${card}` : ''}`} key={`${idx}-${round}`}>
        {passed !== null ? (
          <>
            <div className="gk-modal-emoji"><Ico name="trophy" /></div>
            <div className="gk-word">{tx(TX.passed)}</div>
            <RewardChips show={passed !== null} />
          </>
        ) : shown && (
          <>
            <div className="gk-card-label">{tx(TX.q)}</div>
            <button className="tf-en" onClick={() => say(shown.word.target)}>
              {shown.word.emoji && <span className="tf-emoji">{shown.word.emoji}</span>}
              <span className="gk-word">{shown.word.target}</span>
            </button>
            <div className="tf-eq">=</div>
            <div className="gk-sub tf-tr">{shown.translation}</div>
            {card === 'bad' && <div className="tf-was">{tx(TX.was)} <b>{shown.word.native}</b></div>}
          </>
        )}
      </div>
      <div className="tf-btns">
        <button className="gk-btn green tf-btn" disabled={locked} onClick={() => choose(true)}>✓ {tx(TX.yes)}</button>
        <button className="gk-btn red tf-btn" disabled={locked} onClick={() => choose(false)}>✕ {tx(TX.no)}</button>
      </div>
      <div className={`gk-float${passed !== null ? ' show' : ''}`}>+{passed ?? 5} <Ico name="exp" /></div>
      <GameOver show={over} onRetry={retry} />
    </GamePage>
  );
}
