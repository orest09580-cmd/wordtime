import { useEffect, useMemo, useState } from 'react';
import { useAction, useModeProgress, useWords, type WordItem } from '../lib/game';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { noteMistake } from '../lib/mistakes';
import { Ico } from '../components/Ico';
import { shuffle } from './common';
import { GameLoader, GameOver, GamePage, GameProgress, KIT_TEXT, useL, useLives } from './kit';

const PER_LEVEL = 5;

export default function Find() {
  const tx = useL();
  const { level, ready } = useModeProgress('pairs');
  const words = useWords(ready ? level : undefined);
  const { run } = useAction();
  const say = useSpeak();
  const life = useLives();

  const [started, setStarted] = useState(false);
  // While the "+exp" animation plays the finished board stays on screen.
  const [hold, setHold] = useState(false);
  const [pool, setPool] = useState<WordItem[]>([]);
  const [round, setRound] = useState(0);
  useEffect(() => { if (!hold && words.data) setPool(words.data.slice(0, PER_LEVEL)); }, [words.data, hold]);
  const right = useMemo(() => shuffle(pool), [pool, round]); // eslint-disable-line react-hooks/exhaustive-deps
  const [selL, setSelL] = useState<string | null>(null);
  const [selR, setSelR] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [floatExp, setFloatExp] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [hurt, setHurt] = useState(false);

  const fresh = () => { setMatched([]); setSelL(null); setSelR(null); setFloatExp(null); setWrong([]); };
  // New level → fresh board.
  useEffect(fresh, [pool]);

  useEffect(() => {
    if (!selL || !selR) return;
    if (selL === selR) {
      haptic.success();
      const next = [...matched, selL];
      setMatched(next);
      setSelL(null); setSelR(null);
      if (next.length === pool.length) void complete();
    } else {
      haptic.error();
      noteMistake(selL);
      setWrong([`l:${selL}`, `r:${selR}`]);
      setHurt(true); setTimeout(() => setHurt(false), 450);
      const dead = life.hit();
      setTimeout(() => { setWrong([]); setSelL(null); setSelR(null); if (dead) setOver(true); }, 450);
    }
  }, [selL, selR]); // eslint-disable-line react-hooks/exhaustive-deps

  async function complete() {
    setHold(true);
    await new Promise((r) => setTimeout(r, 300));
    try {
      const r = await run<{ exp: number }>('finish_level', { p_mode: 'pairs', p_level: level });
      setFloatExp(r.exp);
      haptic.success();
      await new Promise((r) => setTimeout(r, 1200));
    } catch { /* toast shown; progress refetch fixes mismatches */ }
    life.reset();
    setHold(false);
  }

  function retry() { haptic.tap(); setOver(false); life.reset(); fresh(); setRound((x) => x + 1); }

  const cls = (side: 'l' | 'r', id: string) => {
    if (matched.includes(id)) return 'gk-opt done';
    const sel = side === 'l' ? selL === id : selR === id;
    return `gk-opt${sel ? ' sel' : ''}${wrong.includes(`${side}:${id}`) ? ' bad' : ''}`;
  };
  const tap = (side: 'l' | 'r', w: WordItem) => {
    if (matched.includes(w.item_id) || wrong.length || over) return;
    if (side === 'l') { say(w.target); setSelL(w.item_id); } else setSelR(w.item_id);
  };

  if (!started) {
    const empty = words.isSuccess && pool.length === 0;
    return (
      <GamePage id="find">
        <GameLoader id="find" ready={words.isSuccess && pool.length > 0} onStart={() => setStarted(true)}
          error={words.isError || empty ? <div className="gk-tip">{tx(KIT_TEXT.noWords)}</div> : undefined} />
      </GamePage>
    );
  }

  return (
    <GamePage id="find" lives={life.lives} className={hurt ? 'gk-hurt' : undefined}>
      <GameProgress label={`LVL ${level}`} value={matched.length} max={PER_LEVEL} />
      <div className="fd-board">
        <div className="fd-col">
          {pool.map((w) => (
            <button key={w.item_id} className={`${cls('l', w.item_id)} fd-en`} onClick={() => tap('l', w)}>
              {w.emoji && <span className="fd-emoji">{w.emoji}</span>}{w.target}
            </button>
          ))}
        </div>
        <div className="fd-col">
          {right.map((w) => (
            <button key={w.item_id} className={cls('r', w.item_id)} onClick={() => tap('r', w)}>{w.native}</button>
          ))}
        </div>
      </div>
      <div className={`gk-float${floatExp ? ' show' : ''}`}>+{floatExp ?? 5} <Ico name="exp" /></div>
      <GameOver show={over} onRetry={retry} />
    </GamePage>
  );
}
