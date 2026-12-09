import { useId, type ReactNode } from 'react';

/** Achievement medals: one per finished story chapter, drawn as SVG in four tiers. */
export interface Achievement { ch: number; name: string; name_uk: string; glyph: Glyph }

type Glyph = 'sprout' | 'paw' | 'eye' | 'star' | 'bolt' | 'hundred' | 'book' | 'heart' | 'target' | 'moon' | 'shield' | 'flame' | 'crown' | 'rocket' | 'gem';

export const ACHIEVEMENTS: Achievement[] = [
  { ch: 1, name: 'Первый шаг', name_uk: 'Перший крок', glyph: 'sprout' },
  { ch: 2, name: 'Без паспорта', name_uk: 'Без паспорта', glyph: 'paw' },
  { ch: 3, name: 'Сыщик', name_uk: 'Нишпорка', glyph: 'eye' },
  { ch: 4, name: 'Уверенный', name_uk: 'Впевнений', glyph: 'star' },
  { ch: 5, name: 'Ловкач', name_uk: 'Спритник', glyph: 'bolt' },
  { ch: 6, name: 'Сто слов', name_uk: 'Сто слів', glyph: 'hundred' },
  { ch: 7, name: 'Знаток', name_uk: 'Знавець', glyph: 'book' },
  { ch: 8, name: 'Любимый внук', name_uk: 'Улюблений онук', glyph: 'heart' },
  { ch: 9, name: 'Меткий', name_uk: 'Влучний', glyph: 'target' },
  { ch: 10, name: 'Ночной путник', name_uk: 'Нічний мандрівник', glyph: 'moon' },
  { ch: 11, name: 'Страж', name_uk: 'Вартовий', glyph: 'shield' },
  { ch: 12, name: 'Огонь', name_uk: 'Вогонь', glyph: 'flame' },
  { ch: 13, name: 'Король дороги', name_uk: 'Король дороги', glyph: 'crown' },
  { ch: 14, name: 'Легенда', name_uk: 'Легенда', glyph: 'rocket' },
  { ch: 15, name: 'Бриллиант', name_uk: 'Діамант', glyph: 'gem' },
];

const TIERS = [
  { hi: '#F6C28F', mid: '#DE8C45', lo: '#A35A22', inner: '#FFF2E4', ink: '#9A5420' }, // bronze
  { hi: '#F1F4FA', mid: '#B7C1D4', lo: '#7A86A0', inner: '#FFFFFF', ink: '#5E6A84' }, // silver
  { hi: '#FFE68A', mid: '#FFC21A', lo: '#CC8C00', inner: '#FFFAE6', ink: '#B07800' }, // gold
  { hi: '#DCD2FF', mid: '#9B85FF', lo: '#5B3FD1', inner: '#F5F1FF', ink: '#5139C9' }, // epic
];
export const tierOf = (i: number) => Math.min(3, Math.floor(i / 4));

const G: Record<Glyph, ReactNode> = {
  sprout: <><path d="M12 21v-8" /><path d="M12 13c0-4.5 3-7 8-7 0 5-3 7.5-8 7z" /><path d="M12 11C12 7 9.5 4.5 4.5 4.5c0 4.5 2.5 7 7.5 6.5z" /></>,
  paw: <><path d="M12 12.5c-3 0-6 3.2-6 5.7 0 1.7 1.4 2.3 2.6 2.3 1.4 0 2.1-.7 3.4-.7s2 .7 3.4.7c1.2 0 2.6-.6 2.6-2.3 0-2.5-3-5.7-6-5.7z" /><ellipse cx="5.5" cy="10" rx="1.9" ry="2.4" /><ellipse cx="9.3" cy="6" rx="1.9" ry="2.5" /><ellipse cx="14.7" cy="6" rx="1.9" ry="2.5" /><ellipse cx="18.5" cy="10" rx="1.9" ry="2.4" /></>,
  eye: <><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z" fill="none" /><circle cx="12" cy="12" r="3.4" /></>,
  star: <path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z" />,
  bolt: <path d="M13.5 2.5L5.5 13.5h5.8L10.3 21.5 18.5 10.5h-5.9z" />,
  hundred: <text x="12" y="16.3" textAnchor="middle" fontSize="11" fontWeight="900" stroke="none" fontFamily="Nunito, system-ui, sans-serif">100</text>,
  book: <><path d="M3.5 5.5C6 4.5 9 4.5 12 6.5v13c-3-2-6-2-8.5-1z" /><path d="M20.5 5.5C18 4.5 15 4.5 12 6.5v13c3-2 6-2 8.5-1z" /></>,
  heart: <path d="M12 20.5S3.5 15.2 3.5 9.3A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8.5 2.5c0 5.9-8.5 11.2-8.5 11.2z" />,
  target: <><circle cx="12" cy="12" r="8.5" fill="none" /><circle cx="12" cy="12" r="4.5" fill="none" /><circle cx="12" cy="12" r="1.4" /></>,
  moon: <path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.3 6.3 0 0 0 10 10z" />,
  shield: <><path d="M12 2.8l7.5 3v6c0 4.6-3.2 8-7.5 9.4C7.7 19.8 4.5 16.4 4.5 11.8v-6z" /><path d="M8.6 12l2.4 2.4 4.4-4.6" fill="none" stroke="#fff" strokeWidth="2.2" /></>,
  flame: <path d="M12 2.5c1 3.5 5.8 5.5 5.8 11a5.8 5.8 0 0 1-11.6 0c0-2.9 1.7-4.6 2.7-5.6.2 1.7 1 2.7 2 3.1C11 8.5 11 5.5 12 2.5z" />,
  crown: <><path d="M3.5 8l4.3 3.8L12 5l4.2 6.8L20.5 8l-1.8 10H5.3z" /><path d="M5.5 20.5h13" fill="none" /></>,
  rocket: <><path d="M12 2.5c3.6 2.2 5.2 6 4.6 11.5H7.4C6.8 8.5 8.4 4.7 12 2.5z" /><path d="M7.4 11.5L4.5 15v3.5l3.4-2.3M16.6 11.5l2.9 3.5v3.5l-3.4-2.3" /><path d="M10 17.5l2 4 2-4" /><circle cx="12" cy="9" r="1.7" fill="#fff" stroke="none" /></>,
  gem: <><path d="M6.5 4h11L21.5 9 12 21 2.5 9z" /><path d="M2.5 9h19M9 4l-2 5 5 12 5-12-2-5" fill="none" stroke="#fff" strokeOpacity="0.7" strokeWidth="1.3" /></>,
};

const HEX = 'M40 4 L71 22 L71 58 L40 76 L9 58 L9 22 Z';

export function Badge({ a, index, state, progress = 0, size = 76 }: {
  a: Achievement; index: number; state: 'done' | 'next' | 'locked'; progress?: number; size?: number;
}) {
  const uid = useId().replace(/:/g, '');
  const tier = TIERS[tierOf(index)];
  const locked = state !== 'done';
  const c = locked ? { hi: 'var(--line)', mid: 'var(--line-strong)', lo: 'var(--line-strong)', inner: 'var(--card)', ink: 'var(--faint)' } : tier;
  const ringLen = 2 * Math.PI * 27;
  return (
    <svg className={`ach-badge ${state}`} width={size} height={size * 1.1} viewBox="0 0 80 88" aria-hidden="true">
      <defs>
        <linearGradient id={`g${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: c.hi }} />
          <stop offset="1" style={{ stopColor: c.mid }} />
        </linearGradient>
      </defs>
      {/* ribbon */}
      <path d="M26 64 L20 86 L28 81 L33 88 L37 70 Z" style={{ fill: c.lo }} />
      <path d="M54 64 L60 86 L52 81 L47 88 L43 70 Z" style={{ fill: c.lo }} />
      {/* medal */}
      <path d={HEX} transform="translate(0 3)" style={{ fill: c.lo }} strokeLinejoin="round" strokeWidth="8" stroke="currentColor" color={locked ? 'var(--line-strong)' : tier.lo} />
      <path d={HEX} fill={`url(#g${uid})`} strokeLinejoin="round" strokeWidth="8" style={{ stroke: `url(#g${uid})` }} />
      <circle cx="40" cy="40" r="25" style={{ fill: c.inner }} />
      {state === 'next' && (
        <circle cx="40" cy="40" r="27" fill="none" style={{ stroke: 'var(--green)' }} strokeWidth="4" strokeLinecap="round"
          strokeDasharray={`${ringLen * Math.max(0.03, progress)} ${ringLen}`} transform="rotate(-90 40 40)" />
      )}
      <g transform="translate(25.6 25.6) scale(1.2)" style={{ fill: c.ink, stroke: c.ink, color: c.ink }} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        {G[a.glyph]}
      </g>
      {!locked && <path d="M17 24 Q22 13 34 9" fill="none" stroke="#fff" strokeOpacity="0.6" strokeWidth="3.5" strokeLinecap="round" />}
      {state === 'locked' && (
        <g transform="translate(52 50)">
          <circle cx="8" cy="8" r="10" style={{ fill: 'var(--card)', stroke: 'var(--line-strong)' }} strokeWidth="2" />
          <rect x="3.5" y="7" width="9" height="7" rx="1.8" style={{ fill: 'var(--faint)' }} />
          <path d="M5.5 7V5.5a2.5 2.5 0 0 1 5 0V7" fill="none" style={{ stroke: 'var(--faint)' }} strokeWidth="1.8" />
        </g>
      )}
    </svg>
  );
}
