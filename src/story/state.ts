import { useSyncExternalStore } from 'react';
import { rpc, GameError } from '../lib/supabase';
import type { Effects } from './types';

/**
 * The story save lives on the server (Orest, 2026-12-09: keys, power and progress must not be editable in the phone,
 * and the same save must open on every device). See migration 021 `story_server_save`.
 * - power, keys and finished episodes change only on the server (`story_start`, `story_finish`, lessons `finish_*`);
 * - the story meters (money £, food, health, flags…) change here as the player plays and are saved to the server
 *   (`story_save`), clamped there;
 * - the phone keeps a copy (`wt_story_srv`) only to show the screen at once; the server's answer always wins.
 * The old phone-only save `wt_story_v3` is sent once (`story_sync(p_import)`) and then removed.
 */
const CACHE = 'wt_story_srv';
const LEGACY = 'wt_story_v3';
const PENDING = 'wt_story_pending'; // a finished episode the server has not confirmed yet (offline)

export const TICKET_PRICE = 800;

/* ── Сила (power) ─────────────────────────────────────────────
 * Episodes cost power. It refills by itself up to 100% only while the player is out of the app (a full tank
 * takes an hour): the app checks in with the server every 20 s, a longer silence counts as being away.
 */
export const POWER_CAP = 100;
export const POWER_REGEN = 10; // % per step while away
export const POWER_REGEN_MS = 6 * 60_000; // 10 steps: 0 → 100% in an hour
const PING_MS = 20_000;
export const EPISODE_COST = 25;
export const DRINK_POWER = 10; // % one energy drink adds (never past 100%)
export const LESSON_DRINKS = 1; // ⚡ energy drinks per finished lesson (given by the server)
/** Rewards on the server are still counted in % of power; the player gets them as drinks (10% = 1, rounded up). */
export const drinksFor = (pct: number) => Math.ceil(pct / DRINK_POWER);
export const LESSON_KEYS = 1; // 🔑 per finished lesson (given by the server)
export const POWER_PRICE = 50; // TIME coins for +100%
export const BOOST_PRICE = 150; // TIME coins: power refills twice as fast for 30 minutes
export const BOOST_MS = 30 * 60_000;
const STALL_CAP_MS = 6 * 3600_000;

export type UpgradeId = 'phrasebook' | 'stall' | 'thermos';

export interface StoryState {
  name: string;
  money: number;
  health: number;
  food: number;
  power: number;
  /** Last moment the server saw the player in the app. */
  seenAt: number;
  /** Away time not yet turned into a +10% step. */
  regenCarry: number;
  /** 🔑 Keys: one for every finished lesson in the games; episodes cost keys as well as power. */
  keys: number;
  /** ⚡ Energy drinks: rewards and lessons give them, one = +10% power (only below 100%). Server-side. */
  drinks: number;
  tank: number;
  boostUntil: number;
  sus: number;
  bank: number;
  flags: string[];
  done: string[];
  up: Record<UpgradeId, number>;
  stallAt: number;
  jobBest: number;
  /** The episode paid for and being played (server). */
  current: string | null;
  /** True once the server's save has arrived in this session. */
  synced: boolean;
}

const fresh = (): StoryState => ({
  name: '', money: 0, health: 100, food: 100, power: POWER_CAP, seenAt: Date.now(), regenCarry: 0, keys: 0, drinks: 0, tank: POWER_CAP,
  boostUntil: 0, sus: 0, bank: 0, flags: [], done: [], up: { phrasebook: 0, stall: 0, thermos: 0 }, stallAt: Date.now(), jobBest: 0,
  current: null, synced: false,
});

function load(): StoryState {
  try {
    localStorage.removeItem('wt_story_v2');
    const raw = localStorage.getItem(CACHE);
    if (raw) return { ...fresh(), ...JSON.parse(raw), synced: false };
  } catch { /* broken copy: wait for the server */ }
  return fresh();
}

let state = load();
const subs = new Set<() => void>();

function set(next: StoryState) {
  state = next;
  try { localStorage.setItem(CACHE, JSON.stringify(state)); } catch { /* private mode */ }
  subs.forEach((f) => f());
}

/** The meters the server stores (everything except power, keys and episodes). */
const meters = (s: StoryState) => ({
  name: s.name, money: s.money, health: s.health, food: s.food, sus: s.sus, bank: s.bank, flags: s.flags, up: s.up,
  stallAt: s.stallAt, jobBest: s.jobBest,
});

interface ServerStory {
  power: number; keys: number; drinks?: number; done: string[]; current: string | null; regenCarry: number; seenAt: number; serverNow: number;
  meters: Partial<Pick<StoryState, 'name' | 'money' | 'health' | 'food' | 'sus' | 'bank' | 'flags' | 'up' | 'stallAt' | 'jobBest'>>;
}

/** Takes the server's save. The phone's clock may differ from the server's: times are shifted to the phone's clock. */
function fromServerStory(sv: ServerStory, keepMeters = false) {
  const shift = Date.now() - sv.serverNow;
  const m = keepMeters ? meters(state) : { ...meters(fresh()), ...sv.meters, up: { ...fresh().up, ...(sv.meters.up ?? {}) } };
  set({
    ...state, ...m, power: sv.power, keys: sv.keys, drinks: sv.drinks ?? 0, done: sv.done, current: sv.current, regenCarry: sv.regenCarry,
    seenAt: sv.seenAt + shift, stallAt: (m.stallAt ?? Date.now()) + (keepMeters ? 0 : shift), synced: true,
  });
}

type Res = { story?: ServerStory; credited?: number; player?: unknown };
/** Called with the player returned by story_finish (the app's player cache is updated in useStorySync). */
let onPlayer: ((p: unknown) => void) | null = null;

/* Counts changes of the meters made in the phone. A server answer to a request sent before the latest change carries
   old meters (Orest, 2026-12-11: £ from Ash's shift showed up only ~15 s later, after the next check-in), so then the
   phone's meters are kept and only power, keys and progress are taken from the answer. */
let metersRev = 0;

async function call(fn: string, args: Record<string, unknown> = {}, keepMeters = false): Promise<Res> {
  const rev = metersRev;
  const r = await rpc<Res>(fn, args);
  if (r?.story) fromServerStory(r.story, keepMeters || rev !== metersRev || savePending);
  if (r?.player && onPlayer) onPlayer(r.player);
  return r ?? {};
}

/* Meters are saved to the server a moment after they change (several quick changes → one save). */
let saveTimer = 0;
let savePending = false;
let saving: Promise<unknown> | null = null;
/** Sends the waiting meters now (and waits for a save already on its way). */
function flushSave(): Promise<unknown> {
  window.clearTimeout(saveTimer);
  if (!savePending) return saving ?? Promise.resolve();
  savePending = false;
  const p: Promise<unknown> = call('story_save', { p_meters: meters(state) }, true)
    .catch(() => { savePending = true; /* the next change or check-in retries */ })
    .finally(() => { if (saving === p) saving = null; });
  saving = p;
  return p;
}
function saveSoon() {
  savePending = true;
  window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => { void flushSave(); }, 1200);
}
function changeMeters(next: StoryState) { metersRev++; set(next); saveSoon(); }

export const boosted = (s: StoryState, now = Date.now()) => s.boostUntil > now;

/**
 * Power right now. It does not grow while the app is open: the server adds what the player was away for when they
 * come back. `nextIn` is how long to stay away for the next +10%.
 */
export function livePower(s: StoryState, now = Date.now()) {
  const cap = s.tank;
  const full = s.power >= cap;
  const speed = boosted(s, now) ? 2 : 1;
  return { value: s.power, nextIn: full ? 0 : Math.max(0, POWER_REGEN_MS - s.regenCarry) / speed, full, cap };
}

/** Time away from the app until power reaches `need` by waiting alone. */
export function waitFor(s: StoryState, need: number, now = Date.now()) {
  const p = livePower(s, now);
  if (p.value >= need) return 0;
  const steps = Math.ceil((need - p.value) / POWER_REGEN);
  return p.nextIn + ((steps - 1) * POWER_REGEN_MS) / (boosted(s, now) ? 2 : 1);
}

export const stallRate = (s: StoryState) => s.up.stall * 6; // £ per hour
export function stallEarned(s: StoryState, now = Date.now()) {
  return Math.max(0, Math.floor((stallRate(s) * Math.min(STALL_CAP_MS, now - s.stallAt)) / 3600_000));
}
export const clientPay = (s: StoryState) => 2 + s.up.phrasebook;
export const mealFood = (s: StoryState) => 40 + s.up.thermos * 15;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Server error code of a failed story call (NOT_ENOUGH_POWER, NOT_ENOUGH_KEYS, EPISODE_LOCKED…). */
export const storyError = (e: unknown) => (e instanceof GameError ? e.code : 'SERVER');

function pendingFinish(): { ep: string; meters: ReturnType<typeof meters> } | null {
  try { const raw = localStorage.getItem(PENDING); return raw ? JSON.parse(raw) : null; } catch { return null; }
}

export const story = {
  get: () => state,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
  /** useStorySync passes the app's player-cache update here. */
  setPlayerSink(f: ((p: unknown) => void) | null) { onPlayer = f; },

  /**
   * Loads the save from the server (and marks the player as present). The first time ever it also sends the
   * old phone-only save, so testers keep their story meters. A finished episode that could not be sent is sent first.
   */
  async sync(): Promise<number> {
    await flushSave(); // fresh £, food… reach the server before its save is loaded back
    const pend = pendingFinish();
    if (pend) {
      try { await call('story_finish', { p_ep: pend.ep, p_meters: pend.meters }); localStorage.removeItem(PENDING); }
      catch (e) { if (storyError(e) !== 'SERVER') localStorage.removeItem(PENDING); }
    }
    let legacy: unknown = null;
    try { const raw = localStorage.getItem(LEGACY); if (raw) legacy = JSON.parse(raw); } catch { /* ignore */ }
    const r = await call('story_sync', legacy ? { p_import: legacy } : {});
    if (legacy) try { localStorage.removeItem(LEGACY); } catch { /* ignore */ }
    return Number(r.credited ?? 0);
  },

  apply(fx: Effects) {
    const s = state;
    changeMeters({
      ...s,
      money: Math.max(0, s.money + (fx.money ?? 0)),
      health: clamp(s.health + (fx.health ?? 0), 0, 100),
      food: clamp(s.food + (fx.food ?? 0), 0, 100),
      sus: clamp(s.sus + (fx.sus ?? 0), 0, 100),
      bank: s.bank + (fx.bank ?? 0),
      flags: fx.flag && !s.flags.includes(fx.flag) ? [...s.flags, fx.flag] : s.flags,
    });
  },

  setName(name: string) { changeMeters({ ...state, name }); },

  /** Opens an episode on the server: it checks the order and takes power and keys. Throws with the server's code. */
  async start(id: string) { await call('story_start', { p_ep: id }); },

  /** Drinks one energy drink on the server: +10% power. Throws NO_DRINKS / POWER_FULL. */
  async drink() { await call('story_drink'); },

  /** Owner's test button: +50 keys and full power (the server checks it is Orest). */
  async devRefill() { await call('story_dev_refill'); },

  /** Shop boost end from the player (shown in the power timer; the server counts it). */
  fromServer(boostUntil: number) {
    if (boostUntil !== state.boostUntil) set({ ...state, boostUntil });
  },

  /**
   * Finishes the episode on the server. Shown as done at once; if the phone is offline the result waits in
   * `wt_story_pending` and is sent with the next sync.
   */
  async finish(id: string) {
    if (state.done.includes(id)) return;
    const m = meters(state);
    window.clearTimeout(saveTimer);
    set({ ...state, done: [...state.done, id], current: null });
    try { localStorage.setItem(PENDING, JSON.stringify({ ep: id, meters: m })); } catch { /* ignore */ }
    try { await call('story_finish', { p_ep: id, p_meters: m }); localStorage.removeItem(PENDING); }
    catch (e) { if (storyError(e) !== 'SERVER') { localStorage.removeItem(PENDING); void story.sync().catch(() => undefined); } }
  },

  eat(price: number) {
    if (state.money < price) return false;
    changeMeters({ ...state, money: state.money - price, food: Math.min(100, state.food + mealFood(state)), health: Math.min(100, state.health + 5) });
    return true;
  },

  /** A night in the hostel: health back, a bit of money gone. */
  rest(price: number) {
    if (state.money < price) return false;
    changeMeters({ ...state, money: state.money - price, health: 100 });
    return true;
  },

  buy(id: UpgradeId, price: number) {
    if (state.money < price) return false;
    changeMeters({ ...state, money: state.money - price, up: { ...state.up, [id]: state.up[id] + 1 },
      ...(id === 'stall' && state.up.stall === 0 ? { stallAt: Date.now() } : {}) });
    return true;
  },

  collectStall() {
    const got = stallEarned(state);
    if (got <= 0) return 0;
    changeMeters({ ...state, money: state.money + got, stallAt: Date.now() });
    return got;
  },

  toBank(amount: number) {
    const a = Math.min(amount, state.money);
    if (a <= 0) return;
    changeMeters({ ...state, money: state.money - a, bank: state.bank + a });
  },

  shiftDone(earned: number, correct: number) {
    changeMeters({ ...state, money: Math.max(0, state.money + earned), jobBest: Math.max(state.jobBest, correct) });
  },

  /** A lost episode (no lives left): the server puts the meters back as they were when it opened. Power and keys stay spent. */
  async fail() {
    window.clearTimeout(saveTimer);
    await call('story_fail').catch(() => undefined);
  },

  async reset() { window.clearTimeout(saveTimer); savePending = false; await call('story_reset'); },
};

/* Presence: while the app is open it checks in with the server; coming back after a pause loads the fresh save. */
let pinging = false;
/** Rewards whose own screen already showed the drinks: a check-in right after them stays quiet. */
let quietUntil = 0;
export function quietCredits(ms = 8000) { quietUntil = Date.now() + ms; }
export function startStoryPresence(onCredit: (n: number) => void) {
  const ping = () => {
    if (pinging || document.visibilityState !== 'visible') return;
    pinging = true;
    story.sync().then((n) => { if (n > 0 && Date.now() > quietUntil) onCredit(n); }).catch(() => undefined).finally(() => { pinging = false; });
  };
  ping();
  const id = window.setInterval(ping, PING_MS);
  const vis = () => { if (document.visibilityState === 'visible') ping(); };
  document.addEventListener('visibilitychange', vis);
  return () => { window.clearInterval(id); document.removeEventListener('visibilitychange', vis); };
}

export function useStory() {
  return useSyncExternalStore(story.subscribe, story.get);
}

export interface UpgradeDef { id: UpgradeId; title: { ru: string; uk: string }; desc: { ru: string; uk: string }; base: number; mult: number; max: number }

export const UPGRADES: UpgradeDef[] = [
  { id: 'phrasebook', title: { ru: 'Разговорник', uk: 'Розмовник' }, desc: { ru: '+1 £ с каждого клиента у Эша', uk: '+1 £ з кожного клієнта в Еша' }, base: 8, mult: 1.7, max: 10 },
  { id: 'stall', title: { ru: 'Чайный лоток', uk: 'Чайний лоток' }, desc: { ru: '+6 £ в час, даже когда ты не в игре', uk: '+6 £ на годину, навіть коли ти не в грі' }, base: 20, mult: 1.6, max: 10 },
  { id: 'thermos', title: { ru: 'Термос', uk: 'Термос' }, desc: { ru: 'Еда сытнее: +15 к сытости', uk: 'Їжа ситніша: +15 до ситості' }, base: 12, mult: 1.8, max: 6 },
];

export const upgradePrice = (u: UpgradeDef, level: number) => Math.round(u.base * Math.pow(u.mult, level));
