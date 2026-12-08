import { useEffect, useState } from 'react';
import { onToast } from '../lib/toast';

export function Toaster() {
  const [msg, setMsg] = useState<{ text: string; kind: string; id: number } | null>(null);
  useEffect(() => onToast((m) => {
    setMsg(m);
    setTimeout(() => setMsg((cur) => (cur?.id === m.id ? null : cur)), 2600);
  }), []);
  if (!msg) return null;
  return <div key={msg.id} className={`wt-toast ${msg.kind}`}>{msg.text}</div>;
}
