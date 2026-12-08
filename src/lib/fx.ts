// Reward effects: game actions report what the player gained, <RewardFx> animates it.
export interface RewardEvent { id: number; exp: number; coins: number; sparks: number; fromLevel: number; toLevel: number }
type Listener = (e: RewardEvent) => void;
const listeners = new Set<Listener>();
let seq = 0;

export function emitReward(e: Omit<RewardEvent, 'id'>) {
  if (e.exp <= 0 && e.coins <= 0 && e.sparks <= 0 && e.toLevel <= e.fromLevel) return;
  const ev = { ...e, id: ++seq };
  listeners.forEach((l) => l(ev));
}

export function onReward(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}

/** Total EXP earned so far: each level n needs n*10 EXP. */
export const totalExp = (level: number, exp: number) => (10 * (level - 1) * level) / 2 + exp;
