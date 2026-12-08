import { useSyncExternalStore } from 'react';
import type { Effects } from './types';

/** Story progress lives only in this browser for now: testers can play without any server changes. */
const KEY = 'wt_story_v2';

export const TICKET_PRICE = 800;

/* ── Сила (power) ─────────────────────────────────────────────
 * Episodes cost power. It refills by itself up to 100%, and lessons or quests add more on top, past 100%.
 */
export const POWER_CAP = 100;
export const POWER_REGEN = 10; // % per minute while away
export const POWER_REGEN_MS = 60_000;
export const EPISODE_COST = 25;
export const LESSON_POWER = 15;
export const POWER_PRICE = 50; // TIME coins for +100%
export const BOOST_PRICE = 150; // TIME coins: power refills twice as fast for 30 minutes
export const BOOST_MS = 30 * 60_000;
export const TANK_PRICE = 1000; // TIME coins: the tank holds 200% forever
export const BIG_TANK = 200;
const STALL_CAP_MS = 6 * 3600_000;

export type UpgradeId = 'phrasebook' | 'stall' | 'thermos';

export interface StoryState {
  name: string;
  money: number;
  health: number;
  food: number;
  power: number;
  powerAt: number;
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
  powerAt: Date.now(),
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
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw); return { ...fresh(), ...s, up: { ...fresh().up, ...s.up } }; }
  } catch { /* broken save: start over */ }
  return fresh();
}

let state = load();
const subs = new Set<() => void>();

function set(next: StoryState) {
  state = next;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: play without saving */ }
  subs.forEach((f) => f());
}

export const boosted = (s: StoryState, now = Date.now()) => s.boostUntil > now;

/** Power right now. Waiting only fills up to the tank; anything above came from lessons and stays. */
export function livePower(s: StoryState, now = Date.now()) {
  const cap = s.tank;
  if (s.power >= cap) return { value: s.power, nextIn: 0, full: true, cap };
  const steps = Math.floor((now - s.powerAt) / POWER_REGEN_MS);
  // Minutes that passed while the x2 boost was on count double.
  const fast = Math.max(0, Math.min(steps, Math.floor((s.boostUntil - s.powerAt) / POWER_REGEN_MS)));
  const value = Math.min(cap, s.power + fast * POWER_REGEN * 2 + (steps - fast) * POWER_REGEN);
  return { value, nextIn: value >= cap ? 0 : POWER_REGEN_MS - ((now - s.powerAt) % POWER_REGEN_MS), full: value >= cap, cap };
}

/** Time until power reaches `need` by waiting alone. */
export function waitFor(s: StoryState, need: number, now = Date.now()) {
  const p = livePower(s, now);
  if (p.value >= need) return 0;
  const steps = Math.ceil((need - p.value) / (POWER_REGEN * (boosted(s, now) ? 2 : 1)));
  return p.nextIn + (steps - 1) * POWER_REGEN_MS;
}

export const stallRate = (s: StoryState) => s.up.stall * 6; // £ per hour
export function stallEarned(s: StoryState, now = Date.now()) {
  return Math.max(0, Math.floor((stallRate(s) * Math.min(STALL_CAP_MS, now - s.stallAt)) / 3600_000));
}
export const clientPay = (s: StoryState) => 2 + s.up.phrasebook;
export const mealFood = (s: StoryState) => 40 + s.up.thermos * 15;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Freezes regenerated power into the save so later changes start from the right value. */
function settled(s: StoryState): StoryState {
  const now = Date.now();
  const p = livePower(s, now);
  // Keep the partial minute already waited, so a save never steals regeneration time.
  const powerAt = p.full ? now : s.powerAt + Math.floor((now - s.powerAt) / POWER_REGEN_MS) * POWER_REGEN_MS;
  return { ...s, power: p.value, powerAt };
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

  /** Pays power for an episode. Every episode makes the hero hungrier, and being hungry hurts. */
  spend(cost: number) {
    const s = settled(state);
    if (s.power < cost) return false;
    const hungry = s.food <= 0;
    const wasFull = s.power >= s.tank;
    set({
      ...s,
      power: s.power - cost,
      // Regeneration starts counting when the tank drops below 100%.
      powerAt: wasFull && s.power - cost < s.tank ? Date.now() : s.powerAt,
      food: Math.max(0, s.food - 10),
      health: hungry ? Math.max(0, s.health - 15) : s.health,
    });
    return true;
  },

  /** Lessons, quests and purchases add power, also past 100%. */
  addPower(n: number) {
    const s = settled(state);
    set({ ...s, power: s.power + n, powerAt: s.power + n >= s.tank ? Date.now() : s.powerAt });
  },

  /** Shop: power refills twice as fast for a while. */
  boost(ms = BOOST_MS) {
    const s = settled(state);
    set({ ...s, boostUntil: Math.max(Date.now(), s.boostUntil) + ms });
  },

  /** Shop: waiting fills up to 200% from now on. */
  bigTank() {
    const s = settled(state);
    set({ ...s, tank: Math.max(s.tank, BIG_TANK) });
  },

  /** The server's boost end and tank (bought in the shop, won in parcels or WordPass) win when they are bigger. */
  fromServer(boostUntil: number, tank: number) {
    if (boostUntil <= state.boostUntil && tank <= state.tank) return;
    const s = settled(state);
    set({ ...s, boostUntil: Math.max(s.boostUntil, boostUntil), tank: Math.max(s.tank, tank) });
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
