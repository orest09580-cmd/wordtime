// Reward kinds the server hands out (wt_private.give), with icons and labels.
type T = (key: string, fb?: string, vars?: Record<string, string | number>) => string;

const DEF: Record<string, { icon: string; key: string; fb: string; counted?: boolean }> = {
  coins: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  time: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  exp: { icon: '⭐', key: 'r_exp', fb: '{n} EXP' },
  // Power rewards are counted in % on the server and reach the player as energy drinks (10% = 1, rounded up).
  power: { icon: '🥤', key: 'r_drinks', fb: 'Энергетики ×{n}' },
  boost_min: { icon: '⚡', key: 'r_boost_min', fb: 'x2 сила {n} мин' },
  keys_boost_min: { icon: '🔑', key: 'r_keys_boost_min', fb: 'Ключи x2 {n} мин' },
  shield_days: { icon: '🛡️', key: 'r_shield_days', fb: 'Щит огонька {n} дн.' },
  // Parcel prizes (migration 032): story keys, food, £ for the grandson, Zina's suspicion down, a crate of 10 drinks.
  keys: { icon: '🔑', key: 'r_keys', fb: 'Ключи ×{n}' },
  food: { icon: '🥙', key: 'r_food', fb: 'Еда +{n}' },
  money: { icon: '💷', key: 'r_money', fb: '£{n} внуку' },
  sus: { icon: '😇', key: 'r_sus', fb: 'Подозрение −{n}' },
  crate: { icon: '🧃', key: 'r_crate', fb: 'Ящик энергетиков ×{n}' },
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
  // Long boosts read better in hours: «x2 сила 3 ч».
  if (kind.endsWith('_min') && amount >= 60 && amount % 60 === 0) {
    const h = amount / 60;
    return kind === 'keys_boost_min' ? t('r_keys_boost_h', 'Ключи x2 {n} ч', { n: h }) : t('r_boost_h', 'x2 сила {n} ч', { n: h });
  }
  const label = t(d.key, d.fb, { n: kind === 'power' ? Math.ceil(amount / 10) : amount });
  return d.counted && amount > 1 ? `${amount}x ${label}` : label;
}

/** WordPass 2027 rewards per level [free, vip], same table as wt_private.wp_reward on the server. */
type R = { kind: string; amount: number };
const r = (kind: string, amount: number): R => ({ kind, amount });
const WP_TABLE: [R, R][] = [
  [r('coins', 50), r('case_normal', 1)],
  [r('case_normal', 1), r('coins', 100)],
  [r('boost_min', 30), r('case_stylish', 1)],
  [r('power', 25), r('shield_days', 3)],
  [r('case_stylish', 1), r('coins', 200)],
  [r('keys_boost_min', 30), r('case_normal', 2)],
  [r('case_normal', 1), r('boost_min', 120)],
  [r('power', 40), r('case_stylish', 2)],
  [r('coins', 100), r('keys_boost_min', 60)],
  [r('case_stylish', 1), r('shield_days', 3)],
  [r('coins', 100), r('case_normal', 3)],
  [r('shield_days', 1), r('case_stylish', 2)],
  [r('power', 50), r('coins', 300)],
  [r('case_normal', 2), r('boost_min', 180)],
  [r('case_premium', 1), r('case_premium', 1)],
  [r('keys_boost_min', 60), r('case_stylish', 2)],
  [r('case_normal', 1), r('coins', 400)],
  [r('power', 75), r('case_premium', 1)],
  [r('coins', 150), r('keys_boost_min', 120)],
  [r('boost_min', 60), r('shield_days', 7)],
  [r('case_stylish', 1), r('coins', 500)],
  [r('coins', 200), r('case_premium', 1)],
  [r('case_normal', 2), r('boost_min', 240)],
  [r('power', 100), r('case_premium', 2)],
  [r('shield_days', 3), r('coins', 600)],
  [r('coins', 250), r('case_premium', 2)],
  [r('case_normal', 3), r('keys_boost_min', 180)],
  [r('power', 100), r('boost_min', 360)],
  [r('case_stylish', 2), r('case_premium', 2)],
  [r('case_premium', 2), r('shield_days', 14)],
];

export function wpReward(level: number) {
  const [free, vip] = WP_TABLE[Math.min(Math.max(level, 1), 30) - 1];
  return { free, vip };
}
