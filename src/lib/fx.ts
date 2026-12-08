// Reward effects: game actions report what the player gained, <RewardFx> animates it.
export interface RewardEvent { id: number; exp: number; coins: number }
type Listener = (e: RewardEvent) => void;
const listeners = new Set<Listener>();
let seq = 0;

export function emitReward(e: Omit<RewardEvent, 'id'>) {
  if (e.exp <= 0 && e.coins <= 0) return;
  const ev = { ...e, id: ++seq };
  listeners.forEach((l) => l(ev));
}

export function onReward(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
