import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { rpc } from '../lib/supabase';
import { fetchWords, useAction, type WordItem } from '../lib/game';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { shuffle } from './common';
import { RewardChips } from '../components/RewardFx';
import { GameLoader, GameOver, GamePage, GameProgress, useL, useLives } from './kit';

interface ReviewWord extends WordItem { misses: number }
const TX = {
  q: { ru: 'Как переводится?', uk: 'Як перекладається?' },
  left: { ru: 'Осталось', uk: 'Залишилось' },
  done: { ru: 'Все ошибки исправлены!', uk: 'Усі помилки виправлено!' },
  empty: { ru: 'Ошибок пока нет', uk: 'Помилок поки немає' },
  doneSub: { ru: 'Слов закреплено: {n}. Опыт: +{exp}.', uk: 'Слів закріплено: {n}. Досвід: +{exp}.' },
  emptySub: { ru: 'Ошибёшься в любой игре — слово появится здесь, и его можно будет закрепить.', uk: 'Помилишся в будь-якій грі — слово з’явиться тут, і його можна буде закріпити.' },
  toLessons: { ru: 'К урокам', uk: 'До уроків' },
};

/** Review mode: works through the words the player got wrong in other games. */
export default function Review() {
  const tx = useL();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { run } = useAction();
  const say = useSpeak();
  const life = useLives();

  const list = useQuery({ queryKey: ['review_words'], queryFn: () => rpc<ReviewWord[]>('review_words', { p_limit: 20 }), staleTime: 0 });
  // Extra wrong answers for when the review list is short.
  const filler = useQuery({ queryKey: ['words', 1, 3], queryFn: () => fetchWords(1, 3), staleTime: Infinity });

  const [started, setStarted] = useState(false);
  const [queue, setQueue] = useState<ReviewWord[] | null>(null);
  const [pick, setPick] = useState<{ id: string; ok: boolean } | null>(null);
  const [earned, setEarned] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [total, setTotal] = useState(0);
  const [over, setOver] = useState(false);
  const [hurt, setHurt] = useState(false);
  // Right answers are sent only when the whole list is done with lives left; running out of lives counts nothing (Orest, 2026-12-10).
  const pending = useRef<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (list.data && queue === null) { setQueue(list.data); setTotal(list.data.length); }
  }, [list.data, queue]);

  const word = started && !over ? queue?.[0] : undefined;
  const options = useMemo(() => {
    if (!word) return [];
    const pool = [...(list.data ?? []), ...(filler.data ?? [])].filter((w) => w.item_id !== word.item_id && w.native !== word.native);
    const seen = new Set<string>();
    const others = shuffle(pool).filter((w) => !seen.has(w.native) && seen.add(w.native)).slice(0, 3);
    return shuffle([word, ...others]);
  }, [word?.item_id, filler.data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (word) say(word.target); }, [word?.item_id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function answer(o: WordItem) {
    if (!word || pick || over) return;
    const ok = o.item_id === word.item_id;
    setPick({ id: o.item_id, ok });
    let dead = false;
    if (ok) haptic.success();
    else { haptic.error(); setHurt(true); setTimeout(() => setHurt(false), 450); dead = life.hit(); }
    if (ok) pending.current.push(word.item_id);
    // A mistake is still remembered on the server (no reward for it).
    else void run('review_answer', { p_item: word.item_id, p_correct: false }, { silent: true }).catch(() => undefined);
    window.setTimeout(() => {
      setPick(null);
      if (dead) { pending.current = []; setOver(true); return; }
      setQueue((q) => {
        if (!q) return q;
        const [head, ...rest] = q;
        // A wrong answer brings the word back a little later; a right one with misses left comes back once more.
        if (!ok) return [...rest.slice(0, 2), { ...head, misses: Math.min(head.misses + 1, 5) }, ...rest.slice(2)];
        if (head.misses > 1) return [...rest, { ...head, misses: head.misses - 1 }];
        return rest;
      });
    }, ok ? 650 : 1100);
  }

  async function retry() {
    haptic.tap();
    life.reset();
    pending.current = [];
    const fresh = await list.refetch();
    setQueue(fresh.data ?? []);
    setTotal(fresh.data?.length ?? 0);
    setOver(false);
  }

  const done = started && queue !== null && queue.length === 0;
  useEffect(() => {
    if (!done) return;
    const items = pending.current;
    pending.current = [];
    if (!items.length) return;
    setSaving(true);
    void (async () => {
      let exp = 0; const fixed = new Set<string>();
      for (const id of items) {
        try {
          const r = await run<{ exp: number }>('review_answer', { p_item: id, p_correct: true }, { silent: true });
          exp += r.exp ?? 0; fixed.add(id);
        } catch { /* keep going */ }
      }
      setEarned(exp); setCleared(fixed.size); setSaving(false);
      void qc.invalidateQueries({ queryKey: ['review_words'] });
    })();
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!started) {
    return (
      <GamePage id="review">
        <GameLoader id="review" ready={!!list.data && !!filler.data} onStart={() => setStarted(true)} />
      </GamePage>
    );
  }

  return (
    <GamePage id="review" lives={life.lives} className={hurt ? 'gk-hurt' : undefined}>
      {done && (
        <div className="gk-card rv-done">
          <img className="rv-zina" src={`${import.meta.env.BASE_URL}story/zina.webp`} alt="" />
          <div className="gk-word">{total ? tx(TX.done) : tx(TX.empty)}</div>
          <p>{saving ? '…' : total ? tx(TX.doneSub).replace('{n}', String(cleared)).replace('{exp}', String(earned)) : tx(TX.emptySub)}</p>
          <RewardChips show={done} />
          <button className="gk-btn" data-vibe onClick={() => navigate('/play')}>{tx(TX.toLessons)}</button>
        </div>
      )}

      {word && (
        <>
          <GameProgress label={`${tx(TX.left)}: ${queue?.length ?? 0}`} value={total - (queue?.length ?? 0)} max={total}
/>
          <div className="gk-card rv-card" key={word.item_id}>
            <div className="gk-card-label">{tx(TX.q)}</div>
            {word.emoji && <span className="rv-emoji">{word.emoji}</span>}
            <div className="gk-word">{word.target}</div>
            <button className="gk-speak" onClick={() => say(word.target)} aria-label="speak">🔊</button>
            <span className="rv-misses">{Array.from({ length: Math.min(word.misses, 5) }, (_, i) => <i key={i} />)}</span>
          </div>
          <div className="gk-opts">
            {options.map((o) => {
              const cls = pick && (o.item_id === word.item_id ? ' ok' : o.item_id === pick.id ? ' bad' : ' dim');
              return <button key={o.item_id} className={`gk-opt${cls || ''}`} onClick={() => answer(o)}>{o.native}</button>;
            })}
          </div>
        </>
      )}
      <GameOver show={over} onRetry={() => void retry()} />
    </GamePage>
  );
}
