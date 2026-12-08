type Listener = (msg: { text: string; kind: 'info' | 'error'; id: number }) => void;
const listeners = new Set<Listener>();
let seq = 0;
export function toast(text: string, kind: 'info' | 'error' = 'info') {
  const m = { text, kind, id: ++seq };
  listeners.forEach((l) => l(m));
}
export function onToast(l: Listener) {
  listeners.add(l);
  return () => { listeners.delete(l); };
}
