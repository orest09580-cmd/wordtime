import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { IconBack } from './Icons';

/** In-page back pill; Telegram's own Back button is wired by <Page back>. */
export function BackLink({ to, k = 'btn_back', fb = 'Назад', className = 'wt-back' }: { to: string; k?: string; fb?: string; className?: string }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <div className={className} role="button" onClick={() => { haptic.tap(); navigate(to); }}>
      <IconBack /> <span>{t(k, fb)}</span>
    </div>
  );
}
