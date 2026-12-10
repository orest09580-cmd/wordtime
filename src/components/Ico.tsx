// WordTime brand icons: flat, bright, no outlines (style «B»). One drawing per thing, used everywhere
// instead of emoji. <Ico name="time" /> is 1em by default, so it follows the text size around it.
import { Fragment, type ReactNode } from 'react';

type Part = [d: string, fill: string, o?: { line?: number; evenodd?: boolean; op?: number }];

const star = (cx: number, cy: number, R: number, r: number) => {
  let d = '';
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r : R;
    d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(1) + ' ' + (cy + rr * Math.sin(a)).toFixed(1);
  }
  return d + 'Z';
};
const circle = (cx: number, cy: number, r: number) => `M${cx} ${cy - r}a${r} ${r} 0 1 0 0.01 0Z`;
const BOLT = 'M37 4L12 36H29L25 60L52 26H35Z';

export const ICONS = {
  time: [
    [circle(32, 32, 27), '#E08E00'],
    [circle(32, 29, 27), '#FFC83D'],
    [circle(32, 29, 20), '#FFE89A', { op: 0.55 }],
    ['M24 15H40L33.5 27L40 40H24L30.5 27Z', '#7C4DFF'],
  ],
  fire: [
    ['M33 4c5 11 18 17 18 33a19 19 0 0 1-38 0c0-9 5-14 9-18 1 7 4 9 7 9-3-9 0-18 4-24Z', '#FF7A1A'],
    ['M32 30c4 5 10 8 10 15a10 10 0 0 1-20 0c0-6 5-9 6-13 1 4 3 5 4 5Z', '#FFD84D'],
  ],
  exp: [[star(32, 34, 28, 13), '#FFC83D'], [star(32, 34, 13, 6), '#FFF4C7', { op: 0.7 }]],
  gift: [
    ['M9 24h46v28a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6Z', '#FF4D7E'],
    ['M6 16h52v12H6Z', '#D61F57'],
    ['M28 16h8v42h-8Z', '#FFFFFF'],
    ['M32 16C26 3 12 5 16 13C18 17 26 17 32 16ZM32 16C38 3 52 5 48 13C46 17 38 17 32 16Z', '#D61F57'],
  ],
  parcel: [
    ['M8 22L32 32V58L8 47Z', '#E9A35E'], ['M56 22L32 32V58L56 47Z', '#BF7432'],
    ['M8 22L32 11L56 22L32 32Z', '#F7CF9E'], ['M19 16.5L43 27V35L37 32.5V29.5L13 19Z', '#7C4DFF'],
  ],
  basket: [
    ['M18 28C18 8 46 8 46 28', '#A8652C', { line: 5 }],
    ['M20 28c3-7 21-7 24 0Z', '#FF4D7E'],
    ['M7 26h50l-5 26a6 6 0 0 1-6 5H18a6 6 0 0 1-6-5Z', '#D99A57'],
    ['M12 37h40M14 47h36', '#F4C68E', { line: 3.5 }],
  ],
  pie: [
    ['M4 38h56l-4 10a6 6 0 0 1-6 5H14a6 6 0 0 1-6-5Z', '#C9772E'],
    ['M6 38c0-13 12-22 26-22s26 9 26 22Z', '#F7B65C'],
    ['M21 27l4 5M32 23v7M43 27l-4 5', '#B8641F', { line: 3.5 }],
  ],
  quest: [
    ['M14 10h36a5 5 0 0 1 5 5v40a5 5 0 0 1-5 5H14a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5Z', '#E9E3FF'],
    ['M23 5h18a3 3 0 0 1 3 3v6H20V8a3 3 0 0 1 3-3Z', '#7C4DFF'],
    ['M17 28l4 4 7-8M17 44l4 4 7-8', '#22C55E', { line: 4.5 }],
    ['M34 29h13M34 45h13', '#B7A8F0', { line: 4.5 }],
  ],
  gem: [
    ['M14 22L24 9H40L50 22L32 57Z', '#8B5CF6'], ['M14 22H50L32 57Z', '#5B2FD0'],
    ['M24 9L32 22L40 9Z', '#C9B3FF'], ['M14 22L24 9L32 22Z', '#5FD3FF', { op: 0.55 }],
  ],
  key: [
    ['M22 12a15 15 0 1 0 0.01 0ZM22 21a6 6 0 1 1-0.01 0Z', '#FFC83D', { evenodd: true }],
    ['M33 24h25v9h-5v7h-8v-7h-12Z', '#FFC83D'],
  ],
  power: [[BOLT, '#2ED47A'], ['M37 4L27 26H35Z', '#9BF2C0', { op: 0.8 }]],
  boost: [[circle(32, 32, 28), '#FF8A1F'], ['M36 11L19 35H30L27 53L45 28H34Z', '#FFFFFF']],
  shield: [
    ['M32 5L54 13V30c0 15-10 23-22 29C20 53 10 45 10 30V13Z', '#38BDF8'],
    ['M32 5V59C20 53 10 45 10 30V13Z', '#A7E6FF', { op: 0.45 }],
    ['M22 31l7 7 13-14', '#FFFFFF', { line: 5.5 }],
  ],
  crown: [
    ['M8 44L5 16l15 12 12-18 12 18 15-12-3 28Z', '#FFC83D'],
    ['M8 44h48v10H8Z', '#E59400'],
    [circle(32, 36, 4.5), '#FF4D7E'], [circle(18, 38, 3), '#7C4DFF'], [circle(46, 38, 3), '#7C4DFF'],
  ],
  snow: [
    [circle(32, 32, 28), '#7DD3FC'],
    ['M32 11v42M13.8 21.5l36.4 21M13.8 42.5l36.4-21', '#FFFFFF', { line: 4.5 }],
    ['M26 14l6 5 6-5M26 50l6-5 6 5', '#FFFFFF', { line: 3.5 }],
  ],
  calendar: [
    ['M10 13h44a4 4 0 0 1 4 4v37a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V17a4 4 0 0 1 4-4Z', '#FFFFFF'],
    ['M6 17a4 4 0 0 1 4-4h44a4 4 0 0 1 4 4v9H6Z', '#FF4D7E'],
    ['M20 7v10M44 7v10', '#C2185B', { line: 5 }],
    ['M15 33h8v7h-8ZM28 33h8v7h-8ZM41 33h8v7h-8ZM15 45h8v7h-8ZM28 45h8v7h-8Z', '#B7A8F0'],
  ],
  trophy: [
    ['M18 14H9c0 11 5 15 10 15M46 14h9c0 11-5 15-10 15', '#E59400', { line: 4.5 }],
    ['M17 7h30v15a15 15 0 0 1-30 0Z', '#FFC83D'],
    ['M28 36h8v10h-8Z', '#E59400'],
    ['M17 46h30v11H17Z', '#7C4DFF'],
  ],
  rocket: [
    ['M24 42h16c0 8-4 14-8 18-4-4-8-10-8-18Z', '#FF8A1F'],
    ['M20 30L9 45l11 2ZM44 30l11 15-11 2Z', '#FF4D7E'],
    ['M32 4c10 8 14 20 12 38H20C18 24 22 12 32 4Z', '#EDEAF7'],
    [circle(32, 22, 6), '#38BDF8'],
  ],
  book: [
    ['M8 14c8-4 17-4 24 2v40c-7-6-16-6-24-2Z', '#FF8A3D'],
    ['M56 14c-8-4-17-4-24 2v40c7-6 16-6 24-2Z', '#D9601A'],
    ['M14 25c4-1 8 0 12 2M14 34c4-1 8 0 12 2', '#FFFFFF', { line: 3 }],
  ],
  cap: [
    ['M16 31v12c8 7 24 7 32 0V31L32 39Z', '#15954A'],
    ['M32 10L60 24L32 38L4 24Z', '#22C55E'],
    ['M54 27v16', '#FFC83D', { line: 3.5 }],
  ],
  bag: [
    ['M23 26v-8a9 9 0 0 1 18 0v8', '#D61F57', { line: 4.5 }],
    ['M11 22h42l-3 32a5 5 0 0 1-5 4H19a5 5 0 0 1-5-4Z', '#FF4D7E'],
  ],
  user: [[circle(32, 20, 12), '#3B82F6'], ['M10 56c2-12 11-18 22-18s20 6 22 18Z', '#1F5FD1']],
} satisfies Record<string, Part[]>;

export type IcoName = keyof typeof ICONS;

export function Ico({ name, size, className }: { name: IcoName; size?: number | string; className?: string }) {
  const s = size ?? '1em';
  return (
    <svg className={`wt-ico${className ? ` ${className}` : ''}`} viewBox="0 0 64 64" width={s} height={s} aria-hidden="true">
      {(ICONS[name] as Part[]).map(([d, fill, o], i) =>
        o?.line ? (
          <path key={i} d={d} fill="none" stroke={fill} strokeWidth={o.line} strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path key={i} d={d} fill={fill} opacity={o?.op} fillRule={o?.evenodd ? 'evenodd' : undefined} />
        ),
      )}
    </svg>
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
