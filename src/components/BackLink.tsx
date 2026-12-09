import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { IconBack } from './Icons';

/** True when this screen was opened from another screen of the app (not by a direct link). */
export const hasAppHistory = () => ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0;

/** Back to the screen the player came from; `fallback` when the app was opened right on this screen. */
export function useGoBack(fallback: string) {
  const navigate = useNavigate();
  return () => { if (hasAppHistory()) navigate(-1); else navigate(fallback, { replace: true }); };
}

/**
 * In-page back pill; Telegram's own Back button is wired by <Page back>.
 * It returns to the previous screen, so the label is a plain «Назад» then, and names `to` only when there is no history.
 */
export function BackLink({ to, k = 'btn_back', fb = 'Назад', className = 'wt-back' }: { to: string; k?: string; fb?: string; className?: string }) {
  const { t } = useI18n();
  const back = useGoBack(to);
  const label = hasAppHistory() ? t('btn_back', 'Назад') : t(k, fb);
  return (
    <div className={className} role="button" onClick={() => { haptic.tap(); back(); }}>
      <IconBack /> <span>{label}</span>
    </div>
  );
}

/** Round back button for screens with a busy header (games). */
export function BackIcon({ to }: { to: string }) {
  const back = useGoBack(to);
  return (
    <button className="wt-icon-btn" aria-label="back" onClick={() => { haptic.tap(); back(); }}>
      <IconBack />
    </button>
  );
}
