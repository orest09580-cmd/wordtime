import { useEffect, useMemo, useState } from 'react';
import { haptic } from '../lib/telegram';
import { speak } from '../lib/tts';
import { shuffle } from '../games/common';
import { voiceOf } from './voices';
import type { ExamQ, L, Step } from './types';

/**
 * The English level test (chapters 8 and 12; specs/004 4.1). A blank form on top of the episode: one question at a time,
 * no lives, nothing is marked right or wrong until «Submit». Then a certificate (passed) or the mistakes and «try again».
 * `fixed: 'fail'` (chapter 8, Rusty's earpiece): always NOT PASSED; 8+ right is shown as 4 (the answers were about the wind).
 */

type Tx = (x: L | string, vars?: Record<string, string | number>) => string;
export type ExamStep = Extract<Step, { k: 'exam' }>;
export interface ExamResult { score: number; total: number; passed: boolean }

const r = (ru: string, uk: string): L => ({ ru, uk });
const UI = {
  head: 'Royal University of Ingleton',
  sub: 'English Level Test',
  listen: r('Послушать', 'Послухати'),
  writePh: r('Ответ по-английски', 'Відповідь англійською'),
  next: r('Дальше', 'Далі'),
  ready: r('Все ответы готовы. Проверять будут только после отправки.', 'Усі відповіді готові. Перевірять лише після надсилання.'),
  submit: r('Submit / Отправить', 'Submit / Надіслати'),
  noLives: r('Без жизней · ответы не подсвечиваются', 'Без життів · відповіді не підсвічуються'),
  mistakes: r('Ошибки', 'Помилки'),
  right: r('Правильно', 'Правильно'),
  yours: r('Твой ответ', 'Твоя відповідь'),
  empty: r('нет ответа', 'немає відповіді'),
  retake: r('Сдать ещё раз', 'Скласти ще раз'),
  retakeHint: r('Вопросы будут в другом порядке. Пересдавать можно сколько угодно.', 'Питання будуть в іншому порядку. Перескладати можна скільки завгодно.'),
  cont: r('Дальше', 'Далі'),
  cert: 'Certificate of English',
  level: 'Level A2',
  awarded: r('Выдан', 'Видано'),
};

type Q = ExamQ & { order?: number[] };
type Ans = number | string | string[] | undefined;

const norm = (v: string) => v.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** A fresh try: questions drawn and ordered anew, the options of each question shuffled. */
function draw(step: ExamStep): Q[] {
  const n = Math.min(step.count ?? step.questions.length, step.questions.length);
  return shuffle(step.questions).slice(0, n).map((q) => (q.k === 'pick' ? { ...q, order: shuffle(q.options.map((_, i) => i)) } : { ...q }));
}

const isRight = (q: Q, a: Ans) => {
  if (a === undefined) return false;
  if (q.k === 'pick') return a === q.answer;
  if (q.k === 'write') return typeof a === 'string' && q.answer.some((x) => norm(x) === norm(a));
  return Array.isArray(a) && a.join(' ') === q.answer.join(' ');
};
const rightText = (q: Q, tx: Tx) => (q.k === 'pick' ? tx(q.options[q.answer]) : q.k === 'write' ? q.answer[0] : q.answer.join(' '));
const ansText = (q: Q, a: Ans, tx: Tx) => (a === undefined ? '' : q.k === 'pick' ? tx(q.options[a as number]) : Array.isArray(a) ? a.join(' ') : String(a));

export function Exam({ step, tx, name, onDone }: { step: ExamStep; tx: Tx; name: string; onDone: (r: ExamResult) => void }) {
  const [qs, setQs] = useState(() => draw(step));
  const [i, setI] = useState(0);
  const [ans, setAns] = useState<Ans[]>([]);
  const [typed, setTyped] = useState('');
  const [built, setBuilt] = useState<number[]>([]);
  const [sent, setSent] = useState(false);
  const q = qs[i];
  const tiles = useMemo(() => (q?.k === 'build' ? shuffle([...q.answer, ...q.extra]) : []), [q]);

  // A listening question plays its phrase as soon as it shows up.
  useEffect(() => { if (!sent && q?.k === 'pick' && q.audio) void speak(q.audio, 'en-GB', 0.85, voiceOf(q.who ?? 'customer')); }, [q, sent]);

  const answer = (a: Ans) => {
    haptic.tap();
    const next = [...ans]; next[i] = a;
    setAns(next); setTyped(''); setBuilt([]);
    setI(i + 1);
  };
  const total = qs.length;
  const correct = qs.filter((x, k) => isRight(x, ans[k])).length;
  const fixedFail = step.fixed === 'fail';
  const score = fixedFail && correct >= step.pass ? step.pass - 4 : correct;
  const passed = !fixedFail && correct >= step.pass;

  const retake = () => { haptic.tap(); setQs(draw(step)); setAns([]); setI(0); setSent(false); };

  let body;
  if (sent) {
    const wrongs = qs.map((x, k) => ({ x, a: ans[k] })).filter(({ x, a }) => !isRight(x, a));
    body = passed ? (
      <div className="ex-result ok">
        <div className="ex-cert">
          <div className="ex-cert-uni">{UI.head}</div>
          <div className="ex-cert-title">{UI.cert}</div>
          <div className="ex-cert-small">{tx(UI.awarded)}</div>
          <div className="ex-cert-name">{name}</div>
          <div className="ex-cert-level">{UI.level}</div>
          <div className="ex-cert-score">PASSED · {score}/{total}</div>
          <div className="ex-seal" aria-hidden>★</div>
        </div>
        <button className="wt-btn green big block" onClick={() => { haptic.win(); onDone({ score, total, passed: true }); }}>{tx(UI.cont)}</button>
      </div>
    ) : (
      <div className="ex-result bad">
        <div className="ex-stamp">NOT PASSED</div>
        <div className="ex-score">{score}/{total}</div>
        <div className="ex-need">You need {step.pass}. Your score: {score}.</div>
        {!fixedFail && wrongs.length > 0 && (
          <div className="ex-wrongs">
            <div className="ex-wrongs-title">{tx(UI.mistakes)}</div>
            {wrongs.map(({ x, a }, k) => (
              <div key={k} className="ex-wrong">
                <div className="ex-wrong-q">{tx(x.q)}{x.k === 'pick' && x.audio ? ` «${x.audio}»` : ''}</div>
                <div className="ex-wrong-a"><s>{ansText(x, a, tx) || tx(UI.empty)}</s></div>
                <div className="ex-wrong-r">✓ {rightText(x, tx)}</div>
              </div>
            ))}
          </div>
        )}
        {fixedFail ? (
          <button className="wt-btn green big block" onClick={() => onDone({ score, total, passed: false })}>{tx(UI.cont)}</button>
        ) : (
          <>
            <div className="ex-hint">{tx(UI.retakeHint)}</div>
            <button className="wt-btn green big block" onClick={retake}>{tx(UI.retake)}</button>
          </>
        )}
      </div>
    );
  } else if (!q) {
    body = (
      <div className="ex-ready">
        <div className="ex-ready-ico">📝</div>
        <p>{tx(UI.ready)}</p>
        <button className="wt-btn green big block" onClick={() => { haptic.tap(); setSent(true); if (passed) haptic.win(); else haptic.error(); }}>{tx(UI.submit)}</button>
      </div>
    );
  } else if (q.k === 'pick') {
    const audio = q.audio;
    body = (
      <>
        <div className="ex-q">{tx(q.q)}</div>
        {audio && <button className="st-listen" onClick={() => { haptic.tap(); void speak(audio, 'en-GB', 0.85, voiceOf(q.who ?? 'customer')); }}>🔊 {tx(UI.listen)}</button>}
        <div className="ex-opts">
          {(q.order ?? q.options.map((_, k) => k)).map((k, n) => (
            <button key={k} className="ex-opt" onClick={() => answer(k)}><i>{'ABCD'[n]}</i>{tx(q.options[k])}</button>
          ))}
        </div>
      </>
    );
  } else if (q.k === 'write') {
    body = (
      <form onSubmit={(e) => { e.preventDefault(); if (typed.trim()) answer(typed.trim()); }}>
        <div className="ex-q">✍️ {tx(q.q)}</div>
        <input className="st-write ex-write" value={typed} enterKeyHint="done" maxLength={80} autoCapitalize="off" autoCorrect="off" spellCheck={false}
          placeholder={tx(UI.writePh)} onChange={(e) => setTyped(e.target.value)} />
        <button className="wt-btn green big block" disabled={!typed.trim()}>{tx(UI.next)}</button>
      </form>
    );
  } else {
    const words = built.map((k) => tiles[k]);
    body = (
      <>
        <div className="ex-q">{tx(q.q)}</div>
        <div className="st-line">{words.length ? words.map((w, j) => <button key={j} className="st-tile on" onClick={() => setBuilt(built.filter((_, k) => k !== j))}>{w}</button>) : <span className="st-line-ph">…</span>}</div>
        <div className="st-tiles">
          {tiles.map((w, k) => <button key={k} className="st-tile" disabled={built.includes(k)} onClick={() => { haptic.tap(); setBuilt([...built, k]); }}>{w}</button>)}
        </div>
        <button className="wt-btn green big block" disabled={!built.length} onClick={() => answer(words)}>{tx(UI.next)}</button>
      </>
    );
  }

  return (
    <div className="ex-wrap">
      <div className="ex-paper">
        <div className="ex-head">
          <div className="ex-crest" aria-hidden>🏛️</div>
          <div><b>{UI.head}</b><small>{UI.sub} · {tx(step.title)}</small></div>
        </div>
        {!sent && (
          <div className="ex-prog">
            <span>{Math.min(i + 1, total)}/{total}</span>
            <div className="ex-prog-bar"><i style={{ width: `${(Math.min(i, total) / total) * 100}%` }} /></div>
            <small>{tx(UI.noLives)}</small>
          </div>
        )}
        <div className="ex-body" key={sent ? 'res' : i}>{body}</div>
      </div>
    </div>
  );
}
