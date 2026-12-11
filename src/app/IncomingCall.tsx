import { useEffect, useState } from 'react';
import { useI18n } from '../lib/i18n';
import { feedback } from '../lib/sfx';

/*
 * «Бабуля 👵» is calling (spec 002, Orest, 2026-12-11): a full-screen incoming call before the prologue.
 * «Сбросить» → the screen goes dark for a second and she calls again, this time without «Сбросить»
 * (you can't hang up on your grandma). It rings (an old phone bell + «дзз-дзз») every 1.5 s until answered.
 * Has the `.wt-start` class, so the home tour waits until it is gone.
 */
const IMG = `${import.meta.env.BASE_URL}story/`;
const RING_EVERY = 1500;

const Handset = () => (
  <svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true">
    <path fill="currentColor" d="M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.12.37 2.33.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1z" />
  </svg>
);

export function IncomingCall({ onAnswer }: { onAnswer: () => void }) {
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const [round, setRound] = useState<1 | 2>(1);
  const [dark, setDark] = useState(false);

  // The bell and the vibration, until she is answered (silent while the screen is dark between the two calls).
  useEffect(() => {
    if (dark) return;
    feedback('ring');
    const id = window.setInterval(() => feedback('ring'), RING_EVERY);
    return () => window.clearInterval(id);
  }, [dark, round]);

  const decline = () => {
    feedback('error');
    setDark(true);
    window.setTimeout(() => { setRound(2); setDark(false); }, 1000);
  };
  const answer = () => { feedback('success'); onAnswer(); };

  const name = uk ? 'Бабуся 👵' : 'Бабуля 👵';
  const sub = round === 2
    ? (uk ? 'Бабуся дзвонить знову… (2)' : 'Бабуля звонит снова… (2)')
    : (uk ? 'дзвонить…' : 'звонит…');

  return (
    <div className="wt-start wt-call">
      <div className="wt-call-bg" style={{ backgroundImage: `url(${IMG}zina.webp)` }} />
      <div className="wt-call-shade" />
      {!dark && (
        <div className="wt-call-in" key={round}>
          <div className="wt-call-kind">{uk ? 'Вхідний виклик · Telegram' : 'Входящий вызов · Telegram'}</div>
          <div className="wt-call-who">
            <div className="wt-call-avatar">
              <i /><i /><i />
              <img src={`${IMG}zina-face.webp`} alt="" />
            </div>
            <h1>{name}</h1>
            <p>{sub}</p>
          </div>
          <div className={`wt-call-actions${round === 2 ? ' one' : ''}`}>
            {round === 1 && (
              <button className="wt-call-btn decline" onClick={decline}>
                <span className="wt-call-round"><Handset /></span>
                <span className="wt-call-label">{uk ? 'Скинути' : 'Сбросить'}</span>
              </button>
            )}
            <button className="wt-call-btn answer" onClick={answer} data-vibe>
              <span className="wt-call-round"><Handset /></span>
              <span className="wt-call-label">{uk ? 'Відповісти' : 'Ответить'}</span>
            </button>
          </div>
        </div>
      )}
      <div className={`wt-call-black${dark ? ' on' : ''}`} />
    </div>
  );
}
