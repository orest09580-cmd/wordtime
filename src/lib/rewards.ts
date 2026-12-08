// Reward kinds the server hands out (wt_private.give), with icons and labels.
type T = (key: string, fb?: string, vars?: Record<string, string | number>) => string;

const DEF: Record<string, { icon: string; key: string; fb: string; counted?: boolean }> = {
  coins: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  time: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  exp: { icon: '⭐', key: 'r_exp', fb: '{n} EXP' },
  power: { icon: '💪', key: 'r_power', fb: '{n}% силы' },
  boost_min: { icon: '⚡', key: 'r_boost_min', fb: 'x2 сила {n} мин' },
  case_normal: { icon: '📦', key: 'r_case_normal', fb: 'ПОСЫЛКА', counted: true },
  case_stylish: { icon: '🧺', key: 'r_case_stylish', fb: 'БОЛЬШАЯ ПОСЫЛКА', counted: true },
  case_premium: { icon: '🥧', key: 'r_case_premium', fb: 'ПОСЫЛКА С ПИРОЖКАМИ', counted: true },
};

export function rewardIcon(kind: string) {
  return DEF[kind]?.icon ?? '🎁';
}

export function rewardLabel(t: T, kind: string, amount: number) {
  const d = DEF[kind];
  if (!d) return `${amount} ${kind.toUpperCase()}`;
  const label = t(d.key, d.fb, { n: amount });
  return d.counted && amount > 1 ? `${amount}x ${label}` : label;
}

/** WordPass 2027 rewards per level [free, vip], same table as wt_private.wp_reward on the server. */
type R = { kind: string; amount: number };
const r = (kind: string, amount: number): R => ({ kind, amount });
const WP_TABLE: [R, R][] = [
  [r('coins', 50), r('case_normal', 1)],
  [r('case_normal', 1), r('coins', 100)],
  [r('coins', 50), r('case_stylish', 1)],
  [r('power', 25), r('case_normal', 2)],
  [r('case_stylish', 1), r('coins', 200)],
  [r('coins', 75), r('case_normal', 2)],
  [r('case_normal', 1), r('power', 75)],
  [r('power', 40), r('case_stylish', 2)],
  [r('coins', 100), r('coins', 250)],
  [r('case_stylish', 1), r('power', 100)],
  [r('coins', 100), r('case_normal', 3)],
  [r('case_normal', 1), r('case_stylish', 2)],
  [r('power', 50), r('coins', 300)],
  [r('case_normal', 2), r('boost_min', 120)],
  [r('case_premium', 1), r('case_premium', 1)],
  [r('coins', 150), r('case_stylish', 2)],
  [r('case_normal', 1), r('coins', 400)],
  [r('power', 75), r('case_premium', 1)],
  [r('coins', 150), r('case_stylish', 3)],
  [r('power', 100), r('power', 200)],
  [r('case_stylish', 1), r('coins', 500)],
  [r('coins', 200), r('case_premium', 1)],
  [r('case_normal', 2), r('power', 150)],
  [r('power', 100), r('case_premium', 2)],
  [r('case_stylish', 2), r('coins', 600)],
  [r('coins', 250), r('case_premium', 2)],
  [r('case_normal', 3), r('case_stylish', 3)],
  [r('power', 125), r('boost_min', 360)],
  [r('case_stylish', 2), r('case_premium', 2)],
  [r('case_premium', 2), r('power', 300)],
];

export function wpReward(level: number) {
  const [free, vip] = WP_TABLE[Math.min(Math.max(level, 1), 30) - 1];
  return { free, vip };
}
