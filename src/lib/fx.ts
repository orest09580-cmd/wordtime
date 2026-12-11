// Reward effects: game actions report what the player gained, <RewardFx> animates it.
/** One popup per action: TIME, plus 🔑 keys and ⚡ energy drinks for a finished lesson. */
export interface RewardEvent { id: number; exp: number; coins: number; keys?: number; drinks?: number }
type Listener = (e: RewardEvent) => void;
const listeners = new Set<Listener>();
let seq = 0;

export function emitReward(e: Omit<RewardEvent, 'id'>) {
  if (e.exp <= 0 && e.coins <= 0 && !(e.keys && e.keys > 0) && !(e.drinks && e.drinks > 0)) return;
  const ev = { ...e, id: ++seq };
  listeners.forEach((l) => l(ev));
}

export function onReward(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
