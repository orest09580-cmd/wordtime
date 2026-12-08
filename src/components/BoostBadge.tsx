import { useI18n } from '../lib/i18n';
import { useBoostTimer } from './useBoost';

/** "🧪 x2 ОПЫТ (mm:ss)" badge used by the game screens. */
export function BoostBadge({ until, kind = 'exp' }: { until: string | null | undefined; kind?: 'exp' | 'sparks' }) {
  const { t } = useI18n();
  const left = useBoostTimer(until);
  return (
    <div className={`boost-badge${left ? '' : ' hidden'}`}>
      {kind === 'exp' ? `🧪 ${t('boost_exp_badge', 'x2 ОПЫТ')}` : `⚡ ${t('boost_sparks_badge', 'x2 ИСКРЫ')}`} (<span className="boost-timer">{left ?? '00:00'}</span>)
    </div>
  );
}
