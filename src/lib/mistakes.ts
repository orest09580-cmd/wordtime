import { rpc } from './supabase';

// Words answered wrong in any game are sent in small batches; the review mode works through them later.
const queue = new Set<string>();
let timer: number | undefined;

export function noteMistake(itemId: string | undefined | null) {
  if (!itemId) return;
  queue.add(itemId);
  window.clearTimeout(timer);
  timer = window.setTimeout(flush, 1500);
}

function flush() {
  const items = [...queue].slice(0, 20);
  items.forEach((i) => queue.delete(i));
  if (items.length) void rpc('log_mistakes', { p_items: items }).catch(() => {});
  if (queue.size) timer = window.setTimeout(flush, 500);
}
