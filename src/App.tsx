import { HashRouter, Route, Routes } from 'react-router';
import { AppNav } from './components/AppNav';
import { useCalendarSync } from './hooks/useCalendarSync';
import { usePomodoroEngine } from './hooks/usePomodoroEngine';
import { BlockDetailScreen } from './screens/BlockDetailScreen';
import { CalendarChangesScreen } from './screens/CalendarChangesScreen';
import { CardsScreen } from './screens/CardsScreen';
import { ChallengeScreen } from './screens/ChallengeScreen';
import { GameScreen } from './screens/GameScreen';
import { LessonScreen } from './screens/LessonScreen';
import { ClosureScreen } from './screens/ClosureScreen';
import { JournalScreen } from './screens/JournalScreen';
import { MockScreen } from './screens/MockScreen';
import { MoreScreen } from './screens/MoreScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { LinkScreen } from './screens/LinkScreen';
import { SyncScreen } from './screens/SyncScreen';
import { useSyncEngine } from './hooks/useSyncEngine';
import { useTheme } from './hooks/useTheme';
import { NotFoundScreen } from './screens/NotFoundScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { TodayScreen } from './screens/TodayScreen';

/** All routes. Kept separate from the router so tests can render it inside a MemoryRouter. */
export function AppRoutes() {
  // Check for lost days when the app opens and at midnight.
  useCalendarSync();
  // Advance the active Pomodoro and keep the screen on during focus.
  usePomodoroEngine();
  useTheme();
  // Sync with the other devices when the app starts (no-op until this device is linked).
  useSyncEngine();
  return (
    <div className="min-h-dvh pb-24 md:pb-8 md:pl-24">
      <main className="mx-auto w-full max-w-5xl px-4 pt-4 md:px-8 md:pt-8">
        <Routes>
          <Route path="/" element={<TodayScreen />} />
          <Route path="/horario" element={<ScheduleScreen />} />
          <Route path="/bloque/:dayId/:blockId" element={<BlockDetailScreen />} />
          <Route path="/tarjetas" element={<CardsScreen />} />
          <Route path="/simulacro" element={<MockScreen />} />
          <Route path="/jugar" element={<GameScreen />} />
          <Route path="/jugar/:unitId/nivel/:levelId" element={<LessonScreen />} />
          <Route path="/jugar/:unitId/reto" element={<ChallengeScreen />} />
          <Route path="/mas" element={<MoreScreen />} />
          <Route path="/cambios" element={<CalendarChangesScreen />} />
          <Route path="/progreso" element={<ProgressScreen />} />
          <Route path="/diario" element={<JournalScreen />} />
          <Route path="/cierre/:dayId" element={<ClosureScreen />} />
          <Route path="/ajustes" element={<SettingsScreen />} />
          <Route path="/sincronizar" element={<SyncScreen />} />
          <Route path="/vincular" element={<LinkScreen />} />
          <Route path="*" element={<NotFoundScreen />} />
        </Routes>
      </main>
      <AppNav />
    </div>
  );
}

// HashRouter: URLs look like /#/horario, which works on GitHub Pages and offline
// without any server-side rewrite rules.
export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
