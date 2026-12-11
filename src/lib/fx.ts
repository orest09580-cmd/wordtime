// Reward effects: game actions report what the player gained, <RewardFx> animates it.
/** One popup per action: TIME, plus 🔑 keys and ⚡ energy drinks for a finished lesson. */
export interface RewardEvent { id: number; exp: number; coins: number; keys?: number; drinks?: number; parcels?: number; at?: number }
type Listener = (e: RewardEvent) => void;
const listeners = new Set<Listener>();
let seq = 0;
let last: RewardEvent | null = null;

/* A result window (game over, level passed) can take the rewards in (Orest, 2026-12-11: the popup flew over the
   result window). While one is open the floating popup is not shown; the window shows the chips itself. */
let slots = 0;
const claimListeners = new Set<() => void>();
export const rewardsClaimed = () => slots > 0;
/** Opens a slot; returns the reward of the last 3 s (it may have come just before the window) and the closer. */
export function claimRewards(): { recent: RewardEvent | null; release: () => void } {
  slots++;
  claimListeners.forEach((l) => l());
  const recent = last && Date.now() - (last.at ?? 0) < 3000 ? last : null;
  let done = false;
  return { recent, release: () => { if (!done) { done = true; slots--; } } };
}
export function onClaim(l: () => void) { claimListeners.add(l); return () => { claimListeners.delete(l); }; }

export function emitReward(e: Omit<RewardEvent, 'id'>) {
  if (e.exp <= 0 && e.coins <= 0 && !(e.keys && e.keys > 0) && !(e.drinks && e.drinks > 0) && !(e.parcels && e.parcels > 0)) return;
  const ev = { ...e, id: ++seq, at: Date.now() };
  last = ev;
  listeners.forEach((l) => l(ev));
}

export function onReward(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
