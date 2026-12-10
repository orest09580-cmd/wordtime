import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useAction, useModeProgress, useWords, type WordItem } from '../lib/game';
import { haptic } from '../lib/telegram';
import { noteMistake } from '../lib/mistakes';
import { Ico } from '../components/Ico';
import { shuffle } from './common';
import { GameLoader, GameOver, GamePage, GameResult, KIT_TEXT, useL, useLives } from './kit';

const ROUND_SEC = 60;
const PASS_SCORE = 400;
const TX = {
  round: { ru: 'Раунд', uk: 'Раунд' },
  score: { ru: 'Очки', uk: 'Очки' },
  combo: { ru: 'Комбо', uk: 'Комбо' },
  need: { ru: 'Нужно 400', uk: 'Треба 400' },
  passed: { ru: 'Раунд пройден!', uk: 'Раунд пройдено!' },
  timeUp: { ru: 'Время вышло!', uk: 'Час вийшов!' },
  max: { ru: 'Макс. комбо', uk: 'Макс. комбо' },
  next: { ru: 'Следующий раунд', uk: 'Наступний раунд' },
  again: { ru: 'Ещё раз', uk: 'Ще раз' },
  back: { ru: 'К урокам', uk: 'До уроків' },
  saving: { ru: 'Сохраняем…', uk: 'Зберігаємо…' },
};

type Phase = 'start' | 'play' | 'end';
type Result = { exp: number; passed: boolean } | null;

export default function SpeedRush() {
  const tx = useL();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { level: round, ready } = useModeProgress('rush');
  const words = useWords(ready ? (round - 1) * 5 + 1 : undefined, ready ? round * 5 : undefined);
  const { run, busy } = useAction();
  const life = useLives();

  const [phase, setPhase] = useState<Phase>('start');
  const [loaderKey, setLoaderKey] = useState(0);
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [maxCombo, setMaxCombo] = useState(1);
  const [time, setTime] = useState(ROUND_SEC);
  const [task, setTask] = useState<{ word: WordItem; options: WordItem[] } | null>(null);
  const [marks, setMarks] = useState<Record<string, 'ok' | 'bad'>>({});
  const [pulse, setPulse] = useState(false);
  const [hurt, setHurt] = useState(false);
  const [result, setResult] = useState<Result>(null);
  // Out of lives: the round is lost, nothing is sent to the server, no reward.
  const [dead, setDead] = useState(false);
  const deck = useRef<WordItem[]>([]);
  const locked = useRef(false);
  const stats = useRef({ score: 0, maxCombo: 1 });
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
    deck.current = [...pool];
    stats.current = { score: 0, maxCombo: 1 };
    life.reset();
    setDead(false);
    setScore(0); setCombo(1); setMaxCombo(1); setTime(ROUND_SEC); setResult(null);
    setPhase('play');
    nextTask();
  }

  function answer(opt: WordItem) {
    if (phase !== 'play' || locked.current || !task) return;
    locked.current = true;
    if (opt.item_id === task.word.item_id) {
      haptic.tap();
      setMarks({ [opt.item_id]: 'ok' });
      deck.current = deck.current.filter((w) => w.item_id !== opt.item_id);
      const s = score + 10 * combo;
      const c = combo + 1;
      stats.current = { score: s, maxCombo: Math.max(stats.current.maxCombo, c) };
      setScore(s); setCombo(c); setMaxCombo(stats.current.maxCombo);
      setPulse(true); setTimeout(() => setPulse(false), 200);
      setTimeout(nextTask, 300);
    } else {
      haptic.error();
      noteMistake(task.word.item_id);
      setMarks({ [opt.item_id]: 'bad', [task.word.item_id]: 'ok' });
      setCombo(1);
      setHurt(true); setTimeout(() => setHurt(false), 450);
      if (life.hit()) { setTimeout(() => { setPhase('end'); setDead(true); }, 600); return; }
      setTimeout(nextTask, 700);
    }
  }

  function again() {
    haptic.tap();
    setPhase('start');
    setLoaderKey((k) => k + 1);
    qc.invalidateQueries({ queryKey: ['progress'] });
  }

  if (phase === 'start') {
    return (
      <GamePage id="rush">
        <GameLoader key={loaderKey} id="rush" ready={pool.length >= 4} onStart={start}
          error={words.isError || (words.isSuccess && pool.length < 4) ? <div className="gk-tip">{tx(KIT_TEXT.noWords)}</div> : undefined} />
      </GamePage>
    );
  }

  const passed = result?.passed ?? score >= PASS_SCORE;
  const t = Math.max(0, time);
  return (
    <GamePage id="rush" lives={life.lives} className={hurt ? 'gk-hurt' : undefined}>
      <div className="sr-hud">
        <div className="sr-stat"><small>{tx(TX.score)}</small><b>{score}</b><i>{tx(TX.need)}</i></div>
        <div className={`sr-clock${t <= 10 ? ' danger' : ''}`} style={{ '--p': `${(t / ROUND_SEC) * 360}deg` } as React.CSSProperties}>
          <span>{t}</span>
        </div>
        <div className="sr-stat right"><small>{tx(TX.combo)}</small><b className={`sr-combo${pulse ? ' pulse' : ''}${combo >= 5 ? ' hot' : ''}`}>x{combo}</b><i>{tx(TX.round)} {round}</i></div>
      </div>
      <div className="gk-card sr-card" key={task?.word.item_id}>
        {task?.word.emoji && <div className="sr-emoji">{task.word.emoji}</div>}
        <div className="gk-word">{task?.word.target ?? '…'}</div>
      </div>
      <div className="gk-opts">
        {task?.options.map((o) => (
          <button key={o.item_id} className={`gk-opt${marks[o.item_id] ? ` ${marks[o.item_id]}` : ''}`} onClick={() => answer(o)}>{o.native}</button>
        ))}
      </div>

      <GameOver show={dead} onRetry={() => { haptic.tap(); start(); }} />
      <GameResult show={phase === 'end' && !dead}
        emoji={passed ? <Ico name="trophy" /> : <Ico name="time" />}
        title={passed ? tx(TX.passed) : tx(TX.timeUp)}
        actions={<>
          <button className="gk-btn" data-vibe disabled={busy || !result} onClick={again}>
            {!result ? tx(TX.saving) : passed ? tx(TX.next) : tx(TX.again)}
          </button>
          <button className="gk-btn ghost" onClick={() => navigate('/play')}>{tx(TX.back)}</button>
        </>}>
        <div className="gk-stats">
          <div className="gk-stat"><small>{tx(TX.score)}</small><b>{score}</b></div>
          <div className="gk-stat"><small>{tx(TX.max)}</small><b>x{maxCombo}</b></div>
          <div className="gk-stat"><small>EXP</small><b>+{result ? result.exp : '…'} <Ico name="exp" /></b></div>
        </div>
      </GameResult>
    </GamePage>
  );
}
