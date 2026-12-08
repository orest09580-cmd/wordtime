import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Page } from '../components/Page';
import { BackLink } from '../components/BackLink';
import { StarIcon } from '../components/Icons';
import { useI18n } from '../lib/i18n';
import { rpc } from '../lib/supabase';
import { fetchWords, useAction, type WordItem } from '../lib/game';
import { useSpeak } from '../lib/useSpeak';
import { haptic } from '../lib/telegram';
import { shuffle } from './common';

interface ReviewWord extends WordItem { misses: number }

/** Review mode: works through the words the player got wrong in other games. */
export default function Review() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { run } = useAction();
  const say = useSpeak();

  const list = useQuery({ queryKey: ['review_words'], queryFn: () => rpc<ReviewWord[]>('review_words', { p_limit: 20 }), staleTime: 0 });
  // Extra wrong answers for when the review list is short.
  const filler = useQuery({ queryKey: ['words', 1, 3], queryFn: () => fetchWords(1, 3), staleTime: Infinity });

  const [queue, setQueue] = useState<ReviewWord[] | null>(null);
  const [pick, setPick] = useState<{ id: string; ok: boolean } | null>(null);
  const [earned, setEarned] = useState(0);
  const [cleared, setCleared] = useState(0);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    if (list.data && queue === null) { setQueue(list.data); setTotal(list.data.length); }
  }, [list.data, queue]);

  const word = queue?.[0];
  const options = useMemo(() => {
    if (!word) return [];
    const pool = [...(list.data ?? []), ...(filler.data ?? [])].filter((w) => w.item_id !== word.item_id && w.native !== word.native);
    const seen = new Set<string>();
    const others = shuffle(pool).filter((w) => !seen.has(w.native) && seen.add(w.native)).slice(0, 3);
    return shuffle([word, ...others]);
  }, [word?.item_id, filler.data]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (word) say(word.target); }, [word?.item_id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function answer(o: WordItem) {
    if (!word || pick) return;
    const ok = o.item_id === word.item_id;
    setPick({ id: o.item_id, ok });
    if (ok) haptic.success(); else haptic.error();
    try {
      const r = await run<{ exp: number; left: number }>('review_answer', { p_item: word.item_id, p_correct: ok }, { silent: true });
      if (ok) { setEarned((e) => e + (r.exp ?? 0)); if (word.misses <= 1) setCleared((c) => c + 1); }
    } catch { /* keep going offline */ }
    window.setTimeout(() => {
      setPick(null);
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

  const done = queue !== null && queue.length === 0;
  useEffect(() => { if (done) void qc.invalidateQueries({ queryKey: ['review_words'] }); }, [done, qc]);

  return (
    <Page name="review" back="/play">
      <main>
        <div className="wt-header">
          <BackLink to="/play" k="back_to_modes" />
          <div className="wt-pill"><span className="ico rv-star"><StarIcon /></span>+{earned}</div>
        </div>

        {!list.data && <div className="wt-empty">{t('loading_v2', 'Загрузка…')}</div>}

        {done && (
          <div className="rv-done">
            <img className="rv-zina" src={`${import.meta.env.BASE_URL}story/zina-cut.png`} alt="" />
            <h1>{total ? t('review_done', 'Все ошибки исправлены!') : t('review_empty', 'Ошибок пока нет')}</h1>
            <p>{total
              ? t('review_done_sub', 'Ты исправил {n} слов и получил {exp} EXP.', { n: cleared, exp: earned })
              : t('review_empty_sub', 'Когда ошибёшься в любой игре, слово появится здесь, и его можно будет закрепить.')}</p>
            <button className="wt-btn green block" onClick={() => navigate('/')}>{t('btn_play_v2', 'Играть')}</button>
          </div>
        )}

        {word && (
          <>
            <div className="rv-progress">
              <div className="wt-progress"><i style={{ width: `${total ? ((total - (queue?.length ?? 0)) / total) * 100 : 0}%`, background: 'var(--yellow)' }} /></div>
              <span>{t('review_left', 'Осталось: {n}', { n: queue?.length ?? 0 })}</span>
            </div>
            <button className="wt-card rv-word" onClick={() => say(word.target)}>
              <span className="rv-label">{t('review_question', 'Как переводится?')}</span>
              {word.emoji && <span className="rv-emoji">{word.emoji}</span>}
              <span className="rv-target">{word.target}</span>
              <span className="rv-speak">🔊</span>
              <span className="rv-misses">{Array.from({ length: Math.min(word.misses, 5) }, (_, i) => <i key={i} />)}</span>
            </button>
            <div className="rv-options">
              {options.map((o) => {
                const cls = pick && (o.item_id === word.item_id ? ' correct' : o.item_id === pick.id ? ' wrong' : ' dim');
                return (
                  <button key={o.item_id} className={`rv-opt${cls || ''}`} onClick={() => answer(o)}>{o.native}</button>
                );
              })}
            </div>
          </>
        )}
      </main>
    </Page>
  );
}
