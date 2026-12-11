import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { tg } from '../lib/telegram';
import { TabBar, type Tab } from './TabBar';
import { hasAppHistory } from './BackLink';
import { Garland } from './Snow';
import { useNewYear } from '../lib/season';

/**
 * Wraps a screen in the shared layout plus its own styles (`.pg-<name>`), adds the colour stripe and the bottom tab bar
 * and wires Telegram's Back button for screens that are not tabs.
 */
export function Page({ name, tab, back, exactBack, children, className }: {
  name: string;
  tab?: Tab;
  /** Where Telegram's Back button leads; omit on tab screens. */
  back?: string;
  /** Always go to `back` (screens whose own flow pushes forward, like the story). Otherwise Back returns to the previous screen. */
  exactBack?: boolean;
  children: ReactNode;
  className?: string;
}) {
  const navigate = useNavigate();
  const ny = useNewYear();

  useEffect(() => {
    window.scrollTo(0, 0);
    const bb = tg?.BackButton;
    if (!bb) return;
    if (!back) { bb.hide(); return; }
    const go = () => { if (!exactBack && hasAppHistory()) navigate(-1); else navigate(back, { replace: true }); };
    bb.onClick(go);
    bb.show();
    return () => { bb.offClick(go); bb.hide(); };
  }, [back, exactBack, navigate]);

  return (
    <div className={`wt-page pg-${name}${tab ? ' has-tabs' : ''}${className ? ` ${className}` : ''}`}>
      {ny ? <Garland /> : <div className="wt-stripe" />}
      {children}
      {tab && <TabBar active={tab} />}
    </div>
  );
}
