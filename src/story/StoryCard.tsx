import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { Ico } from '../components/Ico';
import { NEXT_TEASER, allDone, currentChapter } from './content';
import { POWER_CAP, livePower, useStory } from './state';

const IMG = `${import.meta.env.BASE_URL}story/`;

/** The first thing on the home screen: Zina, the current chapter and one big button. */
export function StoryCard() {
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const l = uk ? 'uk' : 'ru';
  const s = useStory();
  const navigate = useNavigate();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 5000); return () => window.clearInterval(id); }, []);

  const ch = currentChapter(s.done);
  const done = ch.episodes.filter((e) => s.done.includes(e.id)).length;
  const finished = allDone(s.done);
  const p = livePower(s, now);
  const title = finished ? NEXT_TEASER.title[l] : ch.title[l];
  const n = finished ? NEXT_TEASER.n : ch.n;

  return (
    <section className="home-story" onClick={() => { haptic.tap(); navigate('/story'); }} role="button">
      <div className="home-story-bg" />
      <img className="home-story-zina" src={`${IMG}zina.webp`} alt="" />
      <div className="home-story-body">
        <small>{uk ? `Розділ ${n}` : `Глава ${n}`}{finished ? (uk ? ' · незабаром' : ' · скоро') : ''}</small>
        <b>{title}</b>
        {!finished && (
          <div className="home-story-prog">
            <div className="home-story-bar"><i style={{ width: `${(done / ch.episodes.length) * 100}%` }} /></div>
            <span>{done}/{ch.episodes.length}</span>
          </div>
        )}
        <div className="home-story-row">
          <span className={`home-story-power${p.value > p.cap ? ' over' : ''}`}><Ico name="power" /> {p.value}%{p.cap > POWER_CAP ? ` / ${p.cap}` : ''}{s.drinks > 0 && <><span className="home-story-sep" /><Ico name="drink" /> {s.drinks}</>}</span>
          <span className="home-story-btn">{finished ? (uk ? 'Відкрити' : 'Открыть') : done === 0 ? (uk ? 'Почати' : 'Начать') : (uk ? 'Продовжити' : 'Продолжить')}</span>
        </div>
      </div>
    </section>
  );
}

/** Profile entry to «Мой внук»: the hero's money, health, food and Zina's suspicion. */
export function StoryMeCard() {
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const s = useStory();
  const navigate = useNavigate();
  return (
    <div className="wt-card tap home-story-me" onClick={() => { haptic.tap(); navigate('/story/me'); }}>
      <img src={`${IMG}me-face.webp`} alt="" />
      <div className="home-story-me-body">
        <b>{uk ? 'Мій онук' : 'Мой внук'}{s.name ? ` · ${s.name}` : ''}</b>
        <span>£ {s.money} · ❤ {s.health} · 🍗 {s.food} · 👵 {s.sus}%</span>
      </div>
      <span className="home-story-me-go">›</span>
    </div>
  );
}
