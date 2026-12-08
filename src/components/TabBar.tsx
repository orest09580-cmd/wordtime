import { useNavigate } from 'react-router-dom';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';

export type Tab = 'home' | 'play' | 'profile' | 'quests' | 'settings';

const TABS: { id: Tab; path: string; icon: string; key: string; fb: string }[] = [
  { id: 'home', path: '/', icon: '🏠', key: 'tab_home', fb: 'Главная' },
  { id: 'play', path: '/play', icon: '🎮', key: 'tab_play', fb: 'Играть' },
  { id: 'profile', path: '/profile', icon: '👤', key: 'tab_profile', fb: 'Профиль' },
  { id: 'quests', path: '/quests', icon: '📜', key: 'tab_quests', fb: 'Квесты' },
  { id: 'settings', path: '/settings', icon: '⚙️', key: 'tab_settings', fb: 'Настройки' },
];

export function TabBar({ active }: { active: Tab }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  return (
    <div className="tab-bar-container">
      <nav className="tab-bar ready" id="tab-bar">
        {TABS.map((tab) => (
          <a
            key={tab.id}
            href={`#${tab.path}`}
            className={`tab-item${tab.id === active ? ' active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              if (tab.id === active) return;
              haptic.tap();
              navigate(tab.path);
            }}
          >
            <span className="tab-icon">{tab.icon}</span>
            <span className="tab-label">{t(tab.key, tab.fb)}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
