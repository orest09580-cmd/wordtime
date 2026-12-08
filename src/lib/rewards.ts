// Reward kinds the server hands out (wt_private.give), with icons and labels.
type T = (key: string, fb?: string, vars?: Record<string, string | number>) => string;

const DEF: Record<string, { icon: string; key: string; fb: string; counted?: boolean }> = {
  coins: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  time: { icon: '⏳', key: 'r_coins', fb: '{n} TIME' },
  sparks: { icon: '🧠', key: 'r_sparks', fb: '{n} ИСКР' },
  exp: { icon: '⭐', key: 'r_exp', fb: '{n} EXP' },
  case_normal: { icon: '📦', key: 'r_case_normal', fb: 'ОБЫЧНЫЙ КЕЙС', counted: true },
  case_stylish: { icon: '🧰', key: 'r_case_stylish', fb: 'СТИЛЬНЫЙ КЕЙС', counted: true },
  case_premium: { icon: '💎', key: 'r_case_premium', fb: 'ПРЕМИУМ КЕЙС', counted: true },
  farm_v1: { icon: '🖥️', key: 'r_farm_v1', fb: 'ФЕРМА V-1', counted: true },
  farm_v2: { icon: '🗄️', key: 'r_farm_v2', fb: 'ФЕРМА V-2', counted: true },
  farm_v3: { icon: '⚛️', key: 'r_farm_v3', fb: 'ФЕРМА V-3', counted: true },
  farm_v4: { icon: '🌌', key: 'r_farm_v4', fb: 'ФЕРМА V-4', counted: true },
  boost_exp_hours: { icon: '🧪', key: 'r_boost_exp', fb: 'x2 ОПЫТ {n} Ч' },
  boost_sparks_hours: { icon: '⚡', key: 'r_boost_sparks', fb: 'x2 ИСКРЫ {n} Ч' },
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

/** Word Pass rewards, same table as wt_private.wp_reward on the server. */
export function wpReward(level: number) {
  let free = { kind: 'sparks', amount: 100 };
  let vip = { kind: 'sparks', amount: 300 };
  if (level % 2 === 0) { free = { kind: 'coins', amount: 50 }; vip = { kind: 'coins', amount: 150 }; }
  if (level % 3 === 0) free = { kind: 'case_normal', amount: 1 };
  if (level % 4 === 0) vip = level % 8 === 0 ? { kind: 'case_premium', amount: 2 } : { kind: 'case_stylish', amount: 3 };
  if (level === 10) { free = { kind: 'case_stylish', amount: 1 }; vip = { kind: 'farm_v1', amount: 1 }; }
  if (level === 15) { free = { kind: 'case_normal', amount: 3 }; vip = { kind: 'case_premium', amount: 1 }; }
  if (level === 20) { free = { kind: 'farm_v1', amount: 1 }; vip = { kind: 'farm_v2', amount: 1 }; }
  if (level === 25) { free = { kind: 'case_stylish', amount: 2 }; vip = { kind: 'case_premium', amount: 2 }; }
  if (level === 30) { free = { kind: 'case_premium', amount: 1 }; vip = { kind: 'farm_v3', amount: 1 }; }
  return { free, vip };
}
