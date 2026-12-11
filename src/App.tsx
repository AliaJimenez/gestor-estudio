import { HashRouter, Route, Routes } from 'react-router';
import { AppNav } from './components/AppNav';
import { useCalendarSync } from './hooks/useCalendarSync';
import { usePomodoroEngine } from './hooks/usePomodoroEngine';
import { BlockDetailScreen } from './screens/BlockDetailScreen';
import { CalendarChangesScreen } from './screens/CalendarChangesScreen';
import { CardsScreen } from './screens/CardsScreen';
import { ClosureScreen } from './screens/ClosureScreen';
import { JournalScreen } from './screens/JournalScreen';
import { MockScreen } from './screens/MockScreen';
import { MoreScreen } from './screens/MoreScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { PlaceholderScreen } from './screens/PlaceholderScreen';
import { ScheduleScreen } from './screens/ScheduleScreen';
import { TodayScreen } from './screens/TodayScreen';

/** All routes. Kept separate from the router so tests can render it inside a MemoryRouter. */
export function AppRoutes() {
  // Check for lost days when the app opens and at midnight.
  useCalendarSync();
  // Advance the active Pomodoro and keep the screen on during focus.
  usePomodoroEngine();
  return (
    <div className="min-h-dvh pb-24 md:pb-8 md:pl-24">
      <main className="mx-auto w-full max-w-5xl px-4 pt-4 md:px-8 md:pt-8">
        <Routes>
          <Route path="/" element={<TodayScreen />} />
          <Route path="/horario" element={<ScheduleScreen />} />
          <Route path="/bloque/:dayId/:blockId" element={<BlockDetailScreen />} />
          <Route path="/tarjetas" element={<CardsScreen />} />
          <Route path="/simulacro" element={<MockScreen />} />
          <Route path="/mas" element={<MoreScreen />} />
          <Route path="/cambios" element={<CalendarChangesScreen />} />
          <Route path="/progreso" element={<ProgressScreen />} />
          <Route path="/diario" element={<JournalScreen />} />
          <Route path="/cierre/:dayId" element={<ClosureScreen />} />
          <Route path="/ajustes" element={<PlaceholderScreen title="Ajustes" milestone={8} />} />
          <Route path="*" element={<PlaceholderScreen title="Página no encontrada" />} />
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
