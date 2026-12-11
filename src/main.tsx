import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from './lib/i18n';
import { AuthProvider, AuthGate } from './app/Auth';
import { Toaster } from './components/Toaster';
import { RewardFx } from './components/RewardFx';
import { Snow } from './components/Snow';
import { AppRoutes } from './app/Routes';
import './styles/global.css';
import { applyTheme } from './lib/theme';
import { initTapFeedback } from './lib/sfx';
import { checkOnLaunch, UpdateWatcher } from './app/updates';

// Each legacy page's styles are scoped to `.pg-<name>`, so they can all be loaded at once.
const pageStyles = import.meta.glob('./styles/pages/*.css', { eager: true });
void pageStyles;

applyTheme();
initTapFeedback();
void checkOnLaunch();

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AuthProvider>
          <HashRouter>
            <AuthGate>
              <AppRoutes />
            </AuthGate>
          </HashRouter>
          <Toaster />
          <RewardFx />
          <Snow />
          <UpdateWatcher />
        </AuthProvider>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
);
