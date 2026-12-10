import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Ico } from '../components/Ico';
import { useAction, useModeProgress, useWords, type WordItem } from '../lib/game';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { noteMistake } from '../lib/mistakes';
import { shuffle } from './common';
import { GameLoader, GameOver, GamePage, GameProgress, GameResult, KIT_TEXT, useL, useLives } from './kit';

const TX = {
  hint: { ru: 'Нажми, чтобы услышать ещё раз', uk: 'Натисни, щоб почути ще раз' },
  passed: { ru: 'Уровень пройден!', uk: 'Рівень пройдено!' },
  next: { ru: 'Следующий уровень', uk: 'Наступний рівень' },
  back: { ru: 'К урокам', uk: 'До уроків' },
};

export default function Echo() {
  const tx = useL();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { level, ready } = useModeProgress('echo');
  const [playLevel, setPlayLevel] = useState<number | null>(null);
  const words = useWords(playLevel ?? (ready ? level : undefined));
  const { run } = useAction();
  const say = useSpeak();
  const life = useLives();

  const [started, setStarted] = useState(false);
  const [loaderKey, setLoaderKey] = useState(0);
  const [pool, setPool] = useState<WordItem[]>([]);
  const [left, setLeft] = useState<WordItem[]>([]);
  const [target, setTarget] = useState<WordItem | null>(null);
  const [options, setOptions] = useState<WordItem[]>([]);
  const [marks, setMarks] = useState<Record<string, string>>({});
  const [shown, setShown] = useState<string | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [wave, setWave] = useState(0);
  const [over, setOver] = useState(false);
  const [hurt, setHurt] = useState(false);

  useEffect(() => { if (ready && playLevel === null) setPlayLevel(level); }, [ready, level, playLevel]);
  useEffect(() => {
    const w = (words.data ?? []).slice(0, 5);
    setPool(w);
    setLeft(w);
  }, [words.data]);

  const play = (w: WordItem) => { say(w.target); setWave((x) => x + 1); };

  function nextRound(remaining: WordItem[]) {
    setShown(null);
    setMarks({});
    if (!remaining.length) { void complete(); return; }
    const tw = remaining[Math.floor(Math.random() * remaining.length)];
    const distractors = shuffle(pool.filter((w) => w.target !== tw.target)).slice(0, 3);
    setTarget(tw);
    setOptions(shuffle([tw, ...distractors]));
    setTimeout(() => play(tw), 500);
  }

  async function complete() {
    try {
      const r = await run<{ exp: number }>('finish_level', { p_mode: 'echo', p_level: playLevel });
      haptic.success();
      setDone(r.exp);
    } catch { /* toast shown */ }
  }

  function choose(o: WordItem) {
    if (busy || !target || over) return;
    setBusy(true);
    if (o.item_id === target.item_id) {
      haptic.success();
      setMarks({ [o.item_id]: 'ok' });
      setShown(target.native);
      const rest = left.filter((w) => w.item_id !== target.item_id);
      setLeft(rest);
      setTimeout(() => { setBusy(false); nextRound(rest); }, 1200);
    } else {
      haptic.error();
      noteMistake(target.item_id);
      setMarks({ [o.item_id]: 'bad', [target.item_id]: 'ok' });
      setShown(target.native);
      setHurt(true); setTimeout(() => setHurt(false), 450);
      const dead = life.hit();
      setTimeout(() => { setBusy(false); if (dead) setOver(true); else nextRound(left); }, 1300);
    }
  }

  function begin() { life.reset(); setStarted(true); nextRound(left); }

  function retry() { haptic.tap(); setOver(false); life.reset(); setLeft(pool); nextRound(pool); }

  function nextLevel() {
    haptic.tap();
    setDone(null);
    setStarted(false);
    setLoaderKey((k) => k + 1);
    setTarget(null);
    setPlayLevel(null);
    qc.invalidateQueries({ queryKey: ['progress'] });
  }

  if (!started) {
    return (
      <GamePage id="echo">
        <GameLoader key={loaderKey} id="echo" ready={pool.length >= 2} onStart={begin}
          error={words.isError || (words.isSuccess && pool.length < 2) ? <div className="gk-tip">{tx(KIT_TEXT.noWords)}</div> : undefined} />
      </GamePage>
    );
  }

  const total = pool.length || 5;
  return (
    <GamePage id="echo" lives={life.lives} className={hurt ? 'gk-hurt' : undefined}>
      <GameProgress label={`LVL ${playLevel ?? level}`} value={total - left.length} max={total} />
      <div className="ec-zone">
        <button className="ec-btn" onClick={() => target && play(target)} aria-label="play">
          <span className="ec-ring" key={`a${wave}`} />
          <span className="ec-ring two" key={`b${wave}`} />
          <span className="ec-core">🔊</span>
        </button>
        <div className="ec-hint">{tx(TX.hint)}</div>
        <div className={`ec-tr${shown ? ' show' : ''}`}>{shown ?? ' '}</div>
      </div>
      <div className="gk-opts">
        {options.map((o) => (
          <button key={o.item_id} className={`gk-opt${marks[o.item_id] ? ` ${marks[o.item_id]}` : ''}`} onClick={() => choose(o)}>{o.target}</button>
        ))}
      </div>

      <GameOver show={over} onRetry={retry} />
      <GameResult show={done !== null} emoji={<Ico name="trophy" />} title={tx(TX.passed)}
        actions={<>
          <button className="gk-btn" data-vibe onClick={nextLevel}>{tx(TX.next)}</button>
          <button className="gk-btn ghost" onClick={() => navigate('/play')}>{tx(TX.back)}</button>
        </>}>
        <div className="gk-stats"><div className="gk-stat"><small>EXP</small><b>+{done ?? 5} <Ico name="exp" /></b></div></div>
      </GameResult>
    </GamePage>
  );
}
