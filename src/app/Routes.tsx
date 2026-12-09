import { Suspense } from 'react';
import { lazyPage as lazy, PageErrorBoundary } from './lazyPage';
import { Navigate, Route, Routes } from 'react-router-dom';
import { BootScreen } from './Auth';
import Home from '../pages/Home';
import { StorySync } from '../story/useStorySync';
import { ModeGate } from '../pages/Mode';
import { StartFlow } from './StartFlow';

const Mode = lazy(() => import('../pages/Mode'));
const Profile = lazy(() => import('../pages/Profile'));
const Quests = lazy(() => import('../pages/Quests'));
const Settings = lazy(() => import('../pages/Settings'));
const Shop = lazy(() => import('../pages/Shop'));
const Topup = lazy(() => import('../pages/Topup'));
const WordPass = lazy(() => import('../pages/WordPass'));
const Calendar = lazy(() => import('../pages/Calendar'));
const Cases = lazy(() => import('../pages/Cases'));
const Find = lazy(() => import('../games/Find'));
const SpeedRush = lazy(() => import('../games/SpeedRush'));
const Echo = lazy(() => import('../games/Echo'));
const TrueFalse = lazy(() => import('../games/TrueFalse'));
const Ninja = lazy(() => import('../games/Ninja'));
const Tower = lazy(() => import('../games/Tower'));
const Review = lazy(() => import('../games/Review'));
const Story = lazy(() => import('../story/StoryApp'));

export function AppRoutes() {
  return (
    <PageErrorBoundary>
    <Suspense fallback={<BootScreen />}>
      <StorySync />
      <StartFlow />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/play" element={<Mode />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/quests" element={<Quests />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/shop" element={<Shop />} />
        <Route path="/topup" element={<Topup />} />
        <Route path="/wordpass" element={<WordPass />} />
        <Route path="/calendar" element={<Calendar />} />
        <Route path="/cases" element={<Cases />} />
        <Route path="/game/find" element={<Find />} />
        <Route path="/game/rush" element={<ModeGate id="rush"><SpeedRush /></ModeGate>} />
        <Route path="/game/echo" element={<ModeGate id="echo"><Echo /></ModeGate>} />
        <Route path="/game/tf" element={<ModeGate id="true"><TrueFalse /></ModeGate>} />
        <Route path="/game/ninja" element={<Ninja />} />
        <Route path="/game/tower" element={<ModeGate id="tower"><Tower /></ModeGate>} />
        <Route path="/game/review" element={<ModeGate id="review"><Review /></ModeGate>} />
        <Route path="/story/*" element={<Story />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
    </PageErrorBoundary>
  );
}
