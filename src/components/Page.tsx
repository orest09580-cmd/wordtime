import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { tg } from '../lib/telegram';
import { TabBar, type Tab } from './TabBar';

/**
 * Wraps a screen in the shared layout plus its own styles (`.pg-<name>`), adds the colour stripe and the bottom tab bar
 * and wires Telegram's Back button for screens that are not tabs.
 */
export function Page({ name, tab, back, children, className }: {
  name: string;
  tab?: Tab;
  /** Where Telegram's Back button leads; omit on tab screens. */
  back?: string;
  children: ReactNode;
  className?: string;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    window.scrollTo(0, 0);
    const bb = tg?.BackButton;
    if (!bb) return;
    if (!back) { bb.hide(); return; }
    const go = () => navigate(back);
    bb.onClick(go);
    bb.show();
    return () => { bb.offClick(go); bb.hide(); };
  }, [back, navigate]);

  return (
    <div className={`wt-page pg-${name}${tab ? ' has-tabs' : ''}${className ? ` ${className}` : ''}`}>
      <div className="wt-stripe" />
      {children}
      {tab && <TabBar active={tab} />}
    </div>
  );
}
