import { useSyncExternalStore } from 'react';
import type { Effects } from './types';

/**
 * Story progress lives only in this browser for now: testers can play without any server changes.
 * v3: everyone starts over (power that fills only while away, episodes that also need lessons played).
 */
const KEY = 'wt_story_v3';
const OLD_KEYS = ['wt_story_v2'];

export const TICKET_PRICE = 800;

/* ── Сила (power) ─────────────────────────────────────────────
 * Episodes cost power. It refills by itself up to 100% only while the player is out of the app (a full tank
 * takes an hour), and lessons or quests add more on top, past 100%.
 */
export const POWER_CAP = 100;
export const POWER_REGEN = 10; // % per step while away
export const POWER_REGEN_MS = 6 * 60_000; // 10 steps: 0 → 100% in an hour
/** While the app is open it checks in this often; a longer silence means the player was away. */
const PRESENT_TICK_MS = 10_000;
const AWAY_AFTER_MS = 30_000;
export const EPISODE_COST = 25;
export const LESSON_POWER = 10; // % per finished lesson, never past 100%
export const LESSON_KEYS = 1; // 🔑 per finished lesson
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
  /** Last moment the player was in the app: power fills only for the time after it. */
  seenAt: number;
  /** Away time not yet turned into a +10% step. */
  regenCarry: number;
  /** 🔑 Keys: one for every finished lesson in the games; episodes cost keys as well as power. */
  keys: number;
  /** How much waiting can fill: 100%, or 200% after the shop upgrade. */
  tank: number;
  boostUntil: number;
  sus: number;
  bank: number;
  flags: string[];
  done: string[];
  up: Record<UpgradeId, number>;
  stallAt: number;
  jobBest: number;
}

const fresh = (): StoryState => ({
  name: '',
  money: 0,
  health: 100,
  food: 100,
  power: POWER_CAP,
  seenAt: Date.now(),
  regenCarry: 0,
  keys: 0,
  tank: POWER_CAP,
  boostUntil: 0,
  sus: 0,
  bank: 0,
  flags: [],
  done: [],
  up: { phrasebook: 0, stall: 0, thermos: 0 },
  stallAt: Date.now(),
  jobBest: 0,
});

function load(): StoryState {
  try {
    OLD_KEYS.forEach((k) => localStorage.removeItem(k));
    const raw = localStorage.getItem(KEY);
    // The tank is 100% for everyone for now (no more permanent 200%).
    if (raw) { const s = JSON.parse(raw); return { ...fresh(), ...s, tank: POWER_CAP, power: Math.min(POWER_CAP, s.power ?? POWER_CAP), up: { ...fresh().up, ...s.up } }; }
  } catch { /* broken save: start over */ }
  return fresh();
}

let state = load();
const subs = new Set<() => void>();

function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: play without saving */ }
}

function set(next: StoryState) {
  state = next;
  persist();
  subs.forEach((f) => f());
}

export const boosted = (s: StoryState, now = Date.now()) => s.boostUntil > now;

/**
 * Power right now. It does not grow while the app is open: what the player was away for is added when they
 * come back (see `awake`). Waiting only fills up to the tank; anything above came from lessons and stays.
 * `nextIn` is how long to stay away for the next +10%.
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

/** Adds the power earned while the player was away from `s.seenAt` until `now`. Minutes under the x2 boost count double. */
function regen(s: StoryState, now: number): StoryState {
  const away = Math.max(0, now - s.seenAt);
  if (s.power >= s.tank) return { ...s, seenAt: now, regenCarry: 0 };
  const fast = Math.max(0, Math.min(now, s.boostUntil) - s.seenAt);
  const total = s.regenCarry + away + Math.min(fast, away);
  const steps = Math.floor(total / POWER_REGEN_MS);
  const power = Math.min(s.tank, s.power + steps * POWER_REGEN);
  return { ...s, power, seenAt: now, regenCarry: power >= s.tank ? 0 : total % POWER_REGEN_MS };
}

export const stallRate = (s: StoryState) => s.up.stall * 6; // £ per hour
export function stallEarned(s: StoryState, now = Date.now()) {
  return Math.max(0, Math.floor((stallRate(s) * Math.min(STALL_CAP_MS, now - s.stallAt)) / 3600_000));
}
export const clientPay = (s: StoryState) => 2 + s.up.phrasebook;
export const mealFood = (s: StoryState) => 40 + s.up.thermos * 15;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Power changes only when the player comes back, so the current save is already settled. */
const settled = (s: StoryState) => s;

/**
 * Presence: while the app is open it marks `seenAt` every few seconds (without re-rendering anything).
 * Coming back after a longer silence (app closed, phone locked, tab hidden) adds the power earned meanwhile.
 */
function awake() {
  const now = Date.now();
  if (now - state.seenAt > AWAY_AFTER_MS) { set(regen(state, now)); return; }
  state = { ...state, seenAt: now };
  persist();
}

function leave() {
  state = { ...state, seenAt: Date.now() };
  persist();
}

if (typeof document !== 'undefined') {
  awake();
  window.setInterval(() => { if (document.visibilityState === 'visible') awake(); }, PRESENT_TICK_MS);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') awake(); else leave(); });
  window.addEventListener('pagehide', leave);
}

export const story = {
  get: () => state,
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },

  apply(fx: Effects) {
    const s = settled(state);
    set({
      ...s,
      money: Math.max(0, s.money + (fx.money ?? 0)),
      health: clamp(s.health + (fx.health ?? 0), 0, 100),
      food: clamp(s.food + (fx.food ?? 0), 0, 100),
      power: Math.max(0, s.power + (fx.energy ?? 0)),
      sus: clamp(s.sus + (fx.sus ?? 0), 0, 100),
      bank: s.bank + (fx.bank ?? 0),
      flags: fx.flag && !s.flags.includes(fx.flag) ? [...s.flags, fx.flag] : s.flags,
    });
  },

  setName(name: string) { set({ ...state, name }); },

  /** Pays power and keys for an episode. Every episode makes the hero hungrier, and being hungry hurts. */
  spend(cost: number, keys = 0) {
    const s = settled(state);
    if (s.power < cost || s.keys < keys) return false;
    const hungry = s.food <= 0;
    set({
      ...s,
      power: s.power - cost,
      keys: s.keys - keys,
      food: Math.max(0, s.food - 10),
      health: hungry ? Math.max(0, s.health - 15) : s.health,
    });
    return true;
  },

  /** Lessons, quests, gifts and purchases add power, never past the tank (100%). */
  addPower(n: number) {
    const s = settled(state);
    const power = Math.max(s.power, Math.min(s.tank, s.power + n));
    set({ ...s, power, regenCarry: power >= s.tank ? 0 : s.regenCarry });
  },

  /** Developer test button (owner only): +50 keys and a full tank, to play through episodes quickly. */
  devRefill() {
    const s = settled(state);
    set({ ...s, power: s.tank, keys: s.keys + 50, regenCarry: 0 });
  },

  /** A finished lesson: +10% power (up to 100%, nothing when already full) and a key. Returns the power actually added. */
  lessonDone(power: number, keys = LESSON_KEYS): number {
    const s = settled(state);
    const p = Math.max(s.power, Math.min(s.tank, s.power + power));
    set({ ...s, power: p, keys: s.keys + keys, regenCarry: p >= s.tank ? 0 : s.regenCarry });
    return p - s.power;
  },

  /** Shop: power refills twice as fast for a while. */
  boost(ms = BOOST_MS) {
    const s = settled(state);
    set({ ...s, boostUntil: Math.max(Date.now(), s.boostUntil) + ms });
  },

  /**
   * The server's x2 boost end wins when it is later. The tank stays 100% for now: the old «Бак 200% навсегда»
   * is gone (anything above 100% will come only from time-limited boosts).
   */
  fromServer(boostUntil: number, _tank?: number) {
    if (boostUntil <= state.boostUntil) return;
    const s = settled(state);
    set({ ...s, boostUntil });
  },

  finish(id: string) {
    if (!state.done.includes(id)) set({ ...state, done: [...state.done, id] });
  },

  eat(price: number) {
    if (state.money < price) return false;
    set({ ...state, money: state.money - price, food: Math.min(100, state.food + mealFood(state)), health: Math.min(100, state.health + 5) });
    return true;
  },

  /** A night in the hostel: health back, a bit of money gone. */
  rest(price: number) {
    if (state.money < price) return false;
    set({ ...state, money: state.money - price, health: 100 });
    return true;
  },

  buy(id: UpgradeId, price: number) {
    if (state.money < price) return false;
    set({ ...state, money: state.money - price, up: { ...state.up, [id]: state.up[id] + 1 },
      ...(id === 'stall' && state.up.stall === 0 ? { stallAt: Date.now() } : {}) });
    return true;
  },

  collectStall() {
    const got = stallEarned(state);
    if (got <= 0) return 0;
    set({ ...state, money: state.money + got, stallAt: Date.now() });
    return got;
  },

  toBank(amount: number) {
    const a = Math.min(amount, state.money);
    if (a <= 0) return;
    set({ ...state, money: state.money - a, bank: state.bank + a });
  },

  shiftDone(earned: number, correct: number) {
    set({ ...state, money: state.money + earned, jobBest: Math.max(state.jobBest, correct) });
  },

  /**
   * A lost episode (no lives left): everything it changed goes back to how it was at the start.
   * The power and keys paid to open it stay spent, as does any power gained meanwhile.
   */
  restore(snap: StoryState) {
    set({ ...snap, power: state.power, keys: state.keys, seenAt: state.seenAt, regenCarry: state.regenCarry, boostUntil: state.boostUntil });
  },

  reset() { set(fresh()); },
};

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
