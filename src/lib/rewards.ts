// Reward kinds the server hands out (wt_private.give), with icons and labels.
type T = (key: string, fb?: string, vars?: Record<string, string | number>) => string;

const DEF: Record<string, { icon: string; key: string; fb: string; counted?: boolean }> = {
  coins: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  time: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  exp: { icon: '⭐', key: 'r_exp', fb: '{n} EXP' },
  case_normal: { icon: '📦', key: 'r_case_normal', fb: 'ОБЫЧНЫЙ КЕЙС', counted: true },
  case_stylish: { icon: '🧰', key: 'r_case_stylish', fb: 'СТИЛЬНЫЙ КЕЙС', counted: true },
  case_premium: { icon: '💎', key: 'r_case_premium', fb: 'ПРЕМИУМ КЕЙС', counted: true },
  farm_v1: { icon: '🖥️', key: 'r_farm_v1', fb: 'ФЕРМА V-1', counted: true },
  farm_v2: { icon: '🗄️', key: 'r_farm_v2', fb: 'ФЕРМА V-2', counted: true },
  farm_v3: { icon: '⚛️', key: 'r_farm_v3', fb: 'ФЕРМА V-3', counted: true },
  farm_v4: { icon: '🌌', key: 'r_farm_v4', fb: 'ФЕРМА V-4', counted: true },
  boost_exp_hours: { icon: '🧪', key: 'r_boost_exp', fb: 'x2 ОПЫТ {n} Ч' },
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
  [r('exp', 50), r('case_normal', 2)],
  [r('case_stylish', 1), r('coins', 200)],
  [r('coins', 75), r('case_normal', 2)],
  [r('case_normal', 1), r('exp', 150)],
  [r('exp', 75), r('case_stylish', 2)],
  [r('coins', 100), r('coins', 250)],
  [r('case_stylish', 1), r('farm_v1', 1)],
  [r('coins', 100), r('case_normal', 3)],
  [r('case_normal', 1), r('case_stylish', 2)],
  [r('exp', 100), r('coins', 300)],
  [r('case_normal', 2), r('boost_exp_hours', 2)],
  [r('case_premium', 1), r('case_premium', 1)],
  [r('coins', 150), r('case_stylish', 2)],
  [r('case_normal', 1), r('coins', 400)],
  [r('exp', 150), r('case_premium', 1)],
  [r('coins', 150), r('case_stylish', 3)],
  [r('farm_v1', 1), r('farm_v2', 1)],
  [r('case_stylish', 1), r('coins', 500)],
  [r('coins', 200), r('case_premium', 1)],
  [r('case_normal', 2), r('exp', 300)],
  [r('exp', 200), r('case_premium', 2)],
  [r('case_stylish', 2), r('coins', 600)],
  [r('coins', 250), r('case_premium', 2)],
  [r('case_normal', 3), r('case_stylish', 3)],
  [r('exp', 250), r('boost_exp_hours', 6)],
  [r('case_stylish', 2), r('case_premium', 2)],
  [r('case_premium', 2), r('farm_v3', 1)],
];

export function wpReward(level: number) {
  const [free, vip] = WP_TABLE[Math.min(Math.max(level, 1), 30) - 1];
  return { free, vip };
}
