// Simple stroke icons used by the shell (24×24, currentColor).
import type { ReactNode } from 'react';

const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const IconLearn = () => <I><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" /><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" /><path d="M9 8h6" /></I>;
export const IconStory = () => <I><path d="M3 21h18" /><path d="M5 21V10l7-6 7 6v11" /><path d="M10 21v-6h4v6" /></I>;
export const IconQuests = () => <I><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /></I>;
export const IconShop = () => <I><path d="M5 8h14l-1.2 11.2A2 2 0 0 1 15.8 21H8.2a2 2 0 0 1-2-1.8z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></I>;
export const IconProfile = () => <I><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></I>;
export const IconBack = () => <I><path d="M15 5l-7 7 7 7" /></I>;
export const IconGear = () => <I><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></I>;
export const IconChevron = () => <I><path d="M9 5l7 7-7 7" /></I>;
export const IconLock = () => <I><rect x="5" y="11" width="14" height="10" rx="2.5" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></I>;

// Filled, coloured icons for rewards and stats.
export const StarIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9z" fill="#FFC72C" stroke="#E0A400" strokeWidth="1.6" strokeLinejoin="round" />
    <path d="M9.2 9.6l1.6-.3" stroke="#FFF3C4" strokeWidth="1.6" strokeLinecap="round" />
  </svg>
);
export const CoinIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="9.5" fill="#FF9A1F" stroke="#D97300" strokeWidth="1.6" />
    <circle cx="12" cy="12" r="6.3" fill="#FFB54D" />
    <path d="M9 7.5h6M9 16.5h6M9.7 7.8c0 2.6 2.3 3.2 2.3 4.2s-2.3 1.6-2.3 4.2M14.3 7.8c0 2.6-2.3 3.2-2.3 4.2s2.3 1.6 2.3 4.2" stroke="#B35E00" strokeWidth="1.5" strokeLinecap="round" fill="none" />
  </svg>
);
export const SparkIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M13.5 2L5 13.5h6L9.8 22 19 10h-6.2z" fill="#7C6DFF" stroke="#5141E0" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>
);
export const FlameIcon = ({ off = false }: { off?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={off ? { filter: 'grayscale(1)', opacity: 0.45 } : undefined}>
    <path d="M12 2.5c1 3.5 5.5 5.5 5.5 11a5.5 5.5 0 0 1-11 0c0-2.8 1.6-4.4 2.6-5.4.2 1.6.9 2.6 1.9 3C11 8.5 11 5.5 12 2.5z" fill="#FF7A2F" stroke="#D9551A" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M12 21a3 3 0 0 1-3-3c0-1.8 1.6-2.7 2.2-4 .9 1.2 3.8 2 3.8 4a3 3 0 0 1-3 3z" fill="#FFC72C" />
  </svg>
);
export const CalendarIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="4.5" width="18" height="16.5" rx="4" fill="#fff" stroke="#2E97FF" strokeWidth="1.8" />
    <path d="M3 9.5h18V8.5a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4z" fill="#2E97FF" />
    <path d="M8 2.5v4M16 2.5v4" stroke="#136FD0" strokeWidth="2" strokeLinecap="round" />
    <circle cx="8.5" cy="14" r="1.3" fill="#2E97FF" /><circle cx="12" cy="14" r="1.3" fill="#2E97FF" /><circle cx="15.5" cy="14" r="1.3" fill="#2E97FF" />
    <circle cx="8.5" cy="17.5" r="1.3" fill="#9CCBFF" /><circle cx="12" cy="17.5" r="1.3" fill="#9CCBFF" />
  </svg>
);
