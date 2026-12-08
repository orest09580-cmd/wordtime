// Mapping from the legacy public.user_progress row to the new players / player_progress rows.

export interface LegacyRow {
  username: string;
  password: string | null;
  tg_id: number | null;
  created_at: string | null;
  role: string | null;
  display_name: string | null;
  coins: number | null;
  global_exp: number | null;
  global_level: number | null;
  current_level: number | null;
  matched_count: number | null;
  total_pairs_found: number | null;
  rush_level: number | null;
  echo_level: number | null;
  wp_exp: number | null;
  wp_vip_active: boolean | null;
  has_wp_vip: boolean | null;
  wp_claimed_free: unknown;
  wp_claimed_vip: unknown;
  current_streak: number | null;
  last_played_date: string | null;
  streak_freeze: number | null;
  boost_exp_until: string | null;
  boost_sparks_until: string | null;
  cases: Record<string, number> | null;
  farms: Record<string, number> | null;
  last_farm_claim: string | null;
  calendar_month: string | null;
  calendar_claimed: unknown;
  claimed_quests: Record<string, number> | null;
  referrals_count: number | null;
  ev_pulse: number | null;
  ev_click_lvl: number | null;
  ev_energy_lvl: number | null;
  ev_auto_lvl: number | null;
  ev_reward_lvl: number | null;
}

const intArray = (v: unknown): number[] =>
  Array.isArray(v) ? v.map(Number).filter((n) => Number.isFinite(n)) : [];

const n = (v: number | null | undefined, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

export function legacyToPlayer(r: LegacyRow) {
  return {
    legacy_username: r.username,
    display_name: r.display_name?.slice(0, 32) ?? null,
    role: r.role?.toLowerCase() === "admin" ? "admin" : "player",
    coins: Math.max(0, n(r.coins)),
    exp: Math.max(0, n(r.global_exp)),
    level: Math.max(1, n(r.global_level, 1)),
    wp_exp: Math.max(0, n(r.wp_exp)),
    wp_vip: Boolean(r.wp_vip_active || r.has_wp_vip),
    wp_claimed_free: intArray(r.wp_claimed_free),
    wp_claimed_vip: intArray(r.wp_claimed_vip),
    streak: n(r.current_streak),
    streak_freeze: n(r.streak_freeze),
    last_played_date: r.last_played_date,
    boost_exp_until: r.boost_exp_until,
    boost_sparks_until: r.boost_sparks_until,
    cases: { normal: 0, stylish: 0, premium: 0, ...(r.cases ?? {}) },
    farms: { v1: 0, v2: 0, v3: 0, v4: 0, ...(r.farms ?? {}) },
    last_farm_claim: r.last_farm_claim ?? new Date().toISOString(),
    calendar_month: r.calendar_month ?? "",
    calendar_claimed: intArray(r.calendar_claimed),
    claimed_quests: r.claimed_quests ?? {},
    referrals_count: n(r.referrals_count),
    stats: {
      matched_count: n(r.matched_count),
      total_pairs_found: n(r.total_pairs_found),
    },
    event_state: {
      pulse: n(r.ev_pulse),
      clickLvl: n(r.ev_click_lvl, 1),
      energyLvl: n(r.ev_energy_lvl, 1),
      autoLvl: n(r.ev_auto_lvl),
      rewardLvl: n(r.ev_reward_lvl),
    },
    ...(r.created_at ? { created_at: r.created_at } : {}),
  };
}

/** Old site taught English only, so all old levels belong to target 'en'. */
export function legacyToProgress(r: LegacyRow) {
  const rows: { target_lang: string; mode: string; level: number }[] = [];
  if (n(r.current_level, 1) > 1) rows.push({ target_lang: "en", mode: "pairs", level: n(r.current_level, 1) });
  if (n(r.rush_level, 1) > 1) rows.push({ target_lang: "en", mode: "rush", level: n(r.rush_level, 1) });
  if (n(r.echo_level, 1) > 1) rows.push({ target_lang: "en", mode: "echo", level: n(r.echo_level, 1) });
  return rows;
}
