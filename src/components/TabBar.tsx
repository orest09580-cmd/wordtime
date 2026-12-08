import { useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { useI18n } from '../lib/i18n';
import { haptic } from '../lib/telegram';
import { usePlayer, wpClaimable } from '../lib/game';
import { IconLearn, IconProfile, IconShop, IconStory } from './Icons';

/** История (home with Baba Zina) · Уроки (games) · Магазин · Профиль. Quests open from Home and Profile. */
export type Tab = 'home' | 'play' | 'quests' | 'shop' | 'profile' | 'settings';

const TABS: { id: Tab; path: string; icon: ReactNode; key: string; fb: string; c: string }[] = [
  { id: 'home', path: '/', icon: <IconStory />, key: 'tab_story', fb: 'История', c: 'orange' },
  { id: 'play', path: '/play', icon: <IconLearn />, key: 'tab_lessons', fb: 'Уроки', c: 'green' },
  { id: 'shop', path: '/shop', icon: <IconShop />, key: 'tab_shop', fb: 'Магазин', c: 'pink' },
  { id: 'profile', path: '/profile', icon: <IconProfile />, key: 'tab_profile', fb: 'Профиль', c: 'blue' },
];

const ALIAS: Partial<Record<Tab, Tab>> = { quests: 'home', settings: 'profile' };

export function TabBar({ active }: { active: Tab }) {
  const navigate = useNavigate();
  const { t } = useI18n();
  const current = ALIAS[active] ?? active;
  const { data: p } = usePlayer();
  const badges: Partial<Record<Tab, number>> = { shop: wpClaimable(p) };
  return (
    <div className="wt-tabbar">
      <nav>
        {TABS.map((tab) => (
          <a
            key={tab.id}
            href={`#${tab.path}`}
            className={`wt-tab${tab.id === current ? ' active' : ''}`}
            style={{ '--tab-c': `var(--${tab.c})`, '--tab-soft': `var(--${tab.c}-soft)` } as React.CSSProperties}
            onClick={(e) => {
              e.preventDefault();
              haptic.tap();
              navigate(tab.path);
            }}
          >
            <span className="ti">{tab.icon}{!!badges[tab.id] && <span className="wt-count">{badges[tab.id]}</span>}</span>
            <span>{t(tab.key, tab.fb)}</span>
          </a>
        ))}
      </nav>
    </div>
  );
}
