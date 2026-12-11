// Special quest at the top of «Задания» (Orest, 2026-12-11): join Baba Zina's Telegram channel →
// 200 TIME + an ordinary parcel + 5 energy drinks, once. The check is automatic: the edge function `channel-quest`
// asks Telegram whether the player is in the channel. Shimmering card to pull players into the channel.
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { haptic, tg } from '../lib/telegram';
import { toast } from '../lib/toast';
import { emitReward } from '../lib/fx';
import { useI18n } from '../lib/i18n';
import type { Player } from '../lib/game';
import { quietCredits, story } from '../story/state';
import { Ico } from './Ico';

export const CHANNEL_URL = 'https://t.me/wordtime_news';
const IMG = `${import.meta.env.BASE_URL}story/`;

export function ChannelQuest({ done }: { done: boolean }) {
  const { lang } = useI18n();
  const uk = lang === 'uk';
  const qc = useQueryClient();
  const [opened, setOpened] = useState(false);
  const [busy, setBusy] = useState(false);

  const join = () => {
    haptic.tap();
    if (tg) tg.openTelegramLink(CHANNEL_URL); else window.open(CHANNEL_URL, '_blank');
    setOpened(true);
  };

  const check = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.functions.invoke('channel-quest', { body: {} });
      const code = error ? 'SERVER' : (data as { error?: string })?.error;
      if (code === 'NOT_MEMBER') { haptic.error(); toast(uk ? 'Ти ще не в каналі. Вступи й натисни «Перевірити»' : 'Ты ещё не в канале. Вступи и нажми «Проверить»', 'error'); return; }
      if (code === 'ALREADY_CLAIMED') { qc.invalidateQueries({ queryKey: ['player'] }); qc.invalidateQueries({ queryKey: ['quest_progress'] }); return; }
      if (code) { haptic.error(); toast(uk ? 'Помилка мережі. Спробуй ще раз' : 'Ошибка сети. Попробуй ещё раз', 'error'); return; }
      const res = data as { player?: Partial<Player>; coins: number; drinks: number };
      if (res.player) {
        const old = qc.getQueryData<Player>(['player']);
        qc.setQueryData(['player'], { ...(old ?? {}), ...res.player });
      }
      qc.invalidateQueries({ queryKey: ['quest_progress'] });
      haptic.success();
      emitReward({ exp: 0, coins: res.coins, drinks: res.drinks, parcels: 1 });
      quietCredits();
      void story.sync().catch(() => undefined);
    } finally { setBusy(false); }
  };

  if (done) {
    return (
      <div className="cq cq-done">
        <img className="cq-zina-sm" src={`${IMG}zina-face.webp`} alt="" />
        <div className="cq-done-text"><b>{uk ? 'Ти в каналі бабусі!' : 'Ты в канале бабушки!'}</b><small>{uk ? 'Нагороду отримано' : 'Награда получена'}</small></div>
        <span className="cq-check">✓</span>
      </div>
    );
  }

  return (
    <div className="cq">
      <div className="cq-shine" />
      <div className="cq-stars">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</div>
      <div className="cq-top">
        <span className="cq-badge">{uk ? '★ Особливе завдання' : '★ Особое задание'}</span>
      </div>
      <div className="cq-main">
        <div className="cq-text">
          <b>{uk ? 'Вступи в канал баби Зіни' : 'Вступи в канал бабы Зины'}</b>
          <small>{uk ? 'Меми, слова дня, плітки про героїв і нові розділи першими' : 'Мемы, слова дня, сплетни про героев и новые главы первыми'}</small>
        </div>
        <img className="cq-zina" src={`${IMG}zina.webp`} alt="" />
      </div>
      <div className="cq-rewards">
        <span><Ico name="time" /> 200</span>
        <span><Ico name="parcel" /> 1</span>
        <span><Ico name="drink" /> 5</span>
      </div>
      <div className="cq-btns">
        <button className="cq-btn cq-join" onClick={join} data-vibe>{uk ? 'Вступити' : 'Вступить'}</button>
        <button className={`cq-btn cq-verify${opened ? ' hot' : ''}`} disabled={busy} onClick={() => void check()} data-vibe>
          {busy ? '…' : uk ? 'Перевірити' : 'Проверить'}
        </button>
      </div>
    </div>
  );
}
