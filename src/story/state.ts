import { useSyncExternalStore } from 'react';
import type { Effects } from './types';

/** Story progress lives only in this browser for now: testers can play without any server changes. */
const KEY = 'wt_story_v1';

export const TICKET_PRICE = 800;
/** One point of energy comes back every this many ms. */
export const ENERGY_REGEN_MS = 30_000;
const STALL_CAP_MS = 6 * 3600_000;

export type UpgradeId = 'phrasebook' | 'thermos' | 'stall' | 'sneakers';

export interface StoryState {
  name: string;
  money: number;
  health: number;
  food: number;
  energy: number;
  energyAt: number;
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
  food: 40,
  energy: 60,
  energyAt: Date.now(),
  sus: 0,
  bank: 0,
  flags: [],
  done: [],
  up: { phrasebook: 0, thermos: 0, stall: 0, sneakers: 0 },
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

export const maxEnergy = (s: StoryState) => 60 + s.up.thermos * 10;
export const regenMs = (s: StoryState) => Math.round(ENERGY_REGEN_MS * Math.pow(0.85, s.up.sneakers));

/** Energy right now, counting what came back since it was last saved. */
export function liveEnergy(s: StoryState, now = Date.now()) {
  const max = maxEnergy(s);
  if (s.energy >= max) return { value: s.energy, nextIn: 0 };
  const ms = regenMs(s);
  const gained = Math.floor((now - s.energyAt) / ms);
  const value = Math.min(max, s.energy + gained);
  return { value, nextIn: value >= max ? 0 : ms - ((now - s.energyAt) % ms) };
}

export const stallRate = (s: StoryState) => s.up.stall * 6; // £ per hour
export function stallEarned(s: StoryState, now = Date.now()) {
  return Math.max(0, Math.floor((stallRate(s) * Math.min(STALL_CAP_MS, now - s.stallAt)) / 3600_000));
}
export const clientPay = (s: StoryState) => 2 + s.up.phrasebook;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Freezes regenerated energy into the save so later changes start from the right value. */
function settled(s: StoryState): StoryState {
  const now = Date.now();
  return { ...s, energy: liveEnergy(s, now).value, energyAt: now };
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
      energy: clamp(s.energy + (fx.energy ?? 0), 0, maxEnergy(s)),
      sus: clamp(s.sus + (fx.sus ?? 0), 0, 100),
      bank: s.bank + (fx.bank ?? 0),
      flags: fx.flag && !s.flags.includes(fx.flag) ? [...s.flags, fx.flag] : s.flags,
    });
  },

  setName(name: string) { set({ ...state, name }); },

  /** Pays energy for an episode or a shift. Being hungry hurts. */
  spend(energy: number) {
    const s = settled(state);
    if (s.energy < energy) return false;
    const hungry = s.food <= 0;
    set({ ...s, energy: s.energy - energy, food: Math.max(0, s.food - 10), health: hungry ? Math.max(0, s.health - 10) : s.health });
    return true;
  },

  finish(id: string) {
    if (!state.done.includes(id)) set({ ...state, done: [...state.done, id] });
  },

  eat(price: number, food: number) {
    if (state.money < price) return false;
    set({ ...state, money: state.money - price, food: Math.min(100, state.food + food), health: Math.min(100, state.health + 5) });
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
    set({ ...settled(state), money: state.money - price, up: { ...state.up, [id]: state.up[id] + 1 },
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
  { id: 'phrasebook', title: { ru: 'Разговорник', uk: 'Розмовник' }, desc: { ru: '+1 £ с каждого клиента', uk: '+1 £ з кожного клієнта' }, base: 8, mult: 1.7, max: 10 },
  { id: 'thermos', title: { ru: 'Термос', uk: 'Термос' }, desc: { ru: '+10 к максимуму энергии', uk: '+10 до максимуму енергії' }, base: 15, mult: 1.8, max: 8 },
  { id: 'stall', title: { ru: 'Чайный лоток', uk: 'Чайний лоток' }, desc: { ru: '+6 £ в час, даже когда ты не в игре', uk: '+6 £ на годину, навіть коли ти не в грі' }, base: 20, mult: 1.6, max: 10 },
  { id: 'sneakers', title: { ru: 'Кроссовки', uk: 'Кросівки' }, desc: { ru: 'Энергия восстанавливается на 15% быстрее', uk: 'Енергія відновлюється на 15% швидше' }, base: 12, mult: 1.9, max: 6 },
];

export const upgradePrice = (u: UpgradeDef, level: number) => Math.round(u.base * Math.pow(u.mult, level));
