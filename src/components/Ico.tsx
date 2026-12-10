// WordTime brand icons: glossy 3D pictures drawn in ChatGPT in Zina's style (sheet: marketing/icons/icons-3d-original.webp,
// cut by tools/icons-cut.cjs into public/icons/<name>.webp, 144 px, transparent). One picture per thing, used everywhere
// instead of emoji. <Ico name="time" /> is 1em by default, so it follows the text size around it.
import { Fragment, type ReactNode } from 'react';

export const ICON_NAMES = ['time', 'fire', 'exp', 'gift', 'parcel', 'basket', 'pie', 'quest', 'gem', 'key', 'power', 'boost',
  'shield', 'crown', 'snow', 'calendar', 'trophy', 'rocket', 'book', 'cap', 'bag', 'user', 'megaphone', 'heart'] as const;
export type IcoName = (typeof ICON_NAMES)[number];

const SRC = `${import.meta.env.BASE_URL}icons/`;

export function Ico({ name, size, className }: { name: IcoName; size?: number | string; className?: string }) {
  const s = size ?? '1em';
  return (
    <img className={`wt-ico${className ? ` ${className}` : ''}`} src={`${SRC}${name}.webp`} alt="" aria-hidden="true"
      draggable={false} decoding="async" style={{ width: s, height: s }} />
  );
}

/** Emoji that have a brand icon. Anything else stays an emoji. */
export const EMOJI: Record<string, IcoName> = {
  '⏳': 'time', '🔥': 'fire', '⭐': 'exp', '🎁': 'gift', '📦': 'parcel', '🧺': 'basket', '🥧': 'pie',
  '🎯': 'quest', '💎': 'gem', '🔑': 'key', '💪': 'power', '⚡': 'boost', '🛡️': 'shield', '🛡': 'shield',
  '👑': 'crown', '❄️': 'snow', '❄': 'snow', '🏆': 'trophy', '🚀': 'rocket',
};

/** One emoji → its brand icon (or the emoji itself). */
export function Emo({ e, size }: { e: string; size?: number | string }) {
  const n = EMOJI[e];
  return n ? <Ico name={n} size={size} /> : <>{e}</>;
}

const RE = new RegExp(`(${Object.keys(EMOJI).sort((a, b) => b.length - a.length).join('|')})`, 'u');
/** A text with emoji inside («Купить за ⏳ 50») → the same text with brand icons. */
export function withIcons(text: string): ReactNode {
  const bits = text.split(RE);
  if (bits.length === 1) return text;
  return bits.map((b, i) => (EMOJI[b] ? <Ico key={i} name={EMOJI[b]} /> : <Fragment key={i}>{b}</Fragment>));
}
