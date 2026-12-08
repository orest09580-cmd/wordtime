import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { BootScreen } from './Auth';
import Home from '../pages/Home';

const Mode = lazy(() => import('../pages/Mode'));
const Profile = lazy(() => import('../pages/Profile'));
const Quests = lazy(() => import('../pages/Quests'));
const Settings = lazy(() => import('../pages/Settings'));
const Shop = lazy(() => import('../pages/Shop'));
const Topup = lazy(() => import('../pages/Topup'));
const WordPass = lazy(() => import('../pages/WordPass'));
const Calendar = lazy(() => import('../pages/Calendar'));
const Cases = lazy(() => import('../pages/Cases'));
const Farm = lazy(() => import('../pages/Farm'));
const Event = lazy(() => import('../pages/Event'));
const Find = lazy(() => import('../games/Find'));
const SpeedRush = lazy(() => import('../games/SpeedRush'));
const Echo = lazy(() => import('../games/Echo'));
const TrueFalse = lazy(() => import('../games/TrueFalse'));
const Ninja = lazy(() => import('../games/Ninja'));
const Tower = lazy(() => import('../games/Tower'));
const Brain = lazy(() => import('../games/Brain'));
const Review = lazy(() => import('../games/Review'));
const Story = lazy(() => import('../story/StoryApp'));

export function AppRoutes() {
  return (
    <Suspense fallback={<BootScreen />}>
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
        <Route path="/farm" element={<Farm />} />
        <Route path="/event" element={<Event />} />
        <Route path="/game/find" element={<Find />} />
        <Route path="/game/rush" element={<SpeedRush />} />
        <Route path="/game/echo" element={<Echo />} />
        <Route path="/game/tf" element={<TrueFalse />} />
        <Route path="/game/ninja" element={<Ninja />} />
        <Route path="/game/tower" element={<Tower />} />
        <Route path="/game/brain" element={<Brain />} />
        <Route path="/game/review" element={<Review />} />
        <Route path="/story/*" element={<Story />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
