import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';

/** The old in-page "◀ НАЗАД" link; Telegram's own Back button is wired by <Page back>. */
export function BackLink({ to, k = 'btn_back', fb = 'НАЗАД', className = 'back-btn' }: { to: string; k?: string; fb?: string; className?: string }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <div className={className} onClick={() => { haptic.tap(); navigate(to); }}>
      <span style={{ fontSize: 12 }}>◀</span> <span>{t(k, fb)}</span>
    </div>
  );
}
