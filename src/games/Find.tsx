import { useEffect, useMemo, useState } from 'react';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { BoostBadge } from '../components/BoostBadge';
import { useI18n } from '../lib/i18n';
import { isBoostActive, useAction, useModeProgress, usePlayer, useWords, type WordItem } from '../lib/game';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { noteMistake } from '../lib/mistakes';
import { NoWords, shuffle } from './common';

const PER_LEVEL = 5;

export default function Find() {
  const { t } = useI18n();
  const { data: p } = usePlayer();
  const { level, ready } = useModeProgress('pairs');
  const words = useWords(ready ? level : undefined);
  const { run } = useAction();
  const say = useSpeak();

  // While the "+exp" animation plays the finished board stays on screen.
  const [hold, setHold] = useState(false);
  const [pool, setPool] = useState<WordItem[]>([]);
  useEffect(() => { if (!hold && words.data) setPool(words.data.slice(0, PER_LEVEL)); }, [words.data, hold]);
  const right = useMemo(() => shuffle(pool), [pool]);
  const [selL, setSelL] = useState<string | null>(null);
  const [selR, setSelR] = useState<string | null>(null);
  const [matched, setMatched] = useState<string[]>([]);
  const [wrong, setWrong] = useState<string[]>([]);
  const [floatExp, setFloatExp] = useState<number | null>(null);
  const boosted = isBoostActive(p?.boost_exp_until);

  // New level → fresh board.
  useEffect(() => { setMatched([]); setSelL(null); setSelR(null); setFloatExp(null); }, [pool]);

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
      const pair = [`l:${selL}`, `r:${selR}`];
      setWrong(pair);
      setTimeout(() => { setWrong([]); setSelL(null); setSelR(null); }, 400);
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
    setHold(false);
  }

  const cls = (side: 'l' | 'r', id: string) => {
    if (matched.includes(id)) return 'card correct';
    const sel = side === 'l' ? selL === id : selR === id;
    return `card${sel ? ' selected' : ''}${wrong.includes(`${side}:${id}`) ? ' wrong' : ''}`;
  };

  return (
    <Page name="find" back="/play">
      <div className="bg-pattern" />
      <main id="main-content" className="ready">
        <div className="top-header"><BackLink to="/play" k="back_to_modes" /></div>
        <BoostBadge until={p?.boost_exp_until} />
        <div className="progress-section">
          <div className="lvl-info">
            <span>LVL {level}</span>
            <span>{matched.length} / {PER_LEVEL}</span>
          </div>
          <div className="bar-bg"><div className={`bar-fill${boosted ? ' boosted' : ''}`} style={{ width: `${(matched.length / PER_LEVEL) * 100}%` }} /></div>
        </div>

        <div className="game-grid">
          {words.isSuccess && pool.length === 0 && <NoWords />}
          {words.isError && <NoWords error />}
          <div className="col">
            {pool.map((w) => (
              <div key={w.item_id} className={cls('l', w.item_id)}
                onClick={() => { if (matched.includes(w.item_id) || wrong.length) return; haptic.tap(); say(w.target); setSelL(w.item_id); }}>
                {w.target}
              </div>
            ))}
          </div>
          <div className="col">
            {right.map((w) => (
              <div key={w.item_id} className={cls('r', w.item_id)}
                onClick={() => { if (matched.includes(w.item_id) || wrong.length) return; haptic.tap(); setSelR(w.item_id); }}>
                {w.native}
              </div>
            ))}
          </div>
        </div>
      </main>
      <div className={`floating-exp${floatExp ? ' show' : ''}${boosted ? ' boosted' : ''}`}>+{floatExp ?? 5} {t('exp_word', 'ОПЫТ')}</div>
    </Page>
  );
}
