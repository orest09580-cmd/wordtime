import { useEffect, useState } from 'react';
import { onToast } from '../lib/toast';
import { withIcons } from './Ico';

/** Short notices (errors, «куплено»…) in the middle of the screen, like the reward popup (Orest, 2026-12-11: no white bars at the bottom). */
export function Toaster() {
  const [msg, setMsg] = useState<{ text: string; kind: string; id: number } | null>(null);
  useEffect(() => onToast((m) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur?.id === m.id ? null : cur)), 2400);
  }), []);
  if (!msg) return null;
  return (
    <div key={msg.id} className={`wt-toast ${msg.kind}`} role="status" onClick={() => setMsg(null)}>
      <span className="wt-toast-ico">{msg.kind === 'error' ? '!' : '✓'}</span>
      <span className="wt-toast-text">{withIcons(msg.text)}</span>
    </div>
  );
}
