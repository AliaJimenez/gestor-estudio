# Gestor de estudio

Personal, offline-first web app to run a 14-session study plan before a technical interview
(React, TypeScript, Node crawlers, Rust, SQL, tests and technical English).
The UI is in Spanish; code, commits and this README are in English.

> Status: milestone 1 of 8 — typed plan data, weekly **Schedule** (read-only) and **Block detail**.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
```

## Test

```bash
npm test           # Vitest, single run
npm run test:watch
npm run build      # type-check (strict) + production build
```

## Project layout

```
src/
  data/      plan.ts (typed plan), calendar.ts (days off, half day), studyMethods.ts
  domain/    pure, tested logic: time, calendar rules, schedule layout, week view
  store/     Zustand stores persisted to localStorage
  screens/   one component per screen
  components/ shared UI pieces
```

Rule of thumb: anything that can break (dates, schedules, timers, rescheduling) lives in
`src/domain/` as pure functions that receive `now` as an argument, and has unit tests.

## Decisions

- **Time zone:** America/Santo_Domingo is UTC-4 all year, so the app uses a fixed offset
  (`src/data/calendar.ts`) instead of the device time zone. Dates are stored as `YYYY-MM-DD`
  and times as minutes since local midnight.
- **Project folder:** the app lives in `Estudio/gestor-estudio/`.
- **Deadline:** default is **Wed 2027-01-06** (the interview date is announced from Jan 5).
  This gives 2 spare study days (Jan 5 and Jan 6) after the last session.
- **Plan size:** the JSON has 14 sessions ("Días 13 y 14" are merged on Jan 3; the last one is labelled "Día 15").
- **Ids:** days, blocks and resources get stable ids (`d01`, `d01-b1`, `d01-r1`) so saved progress survives updates.
- **Resource titles** are deduced from each URL. No resource was added, removed or reordered.
- **Suggested time per resource** is an estimate: the day's theory minutes split evenly across its resources,
  rounded to 5 min (minimum 10). It is not part of the original plan.
- **"Al terminar debo poder…"** is built from the block's own title/description with one fixed sentence per block type.
- **Router:** `HashRouter` (`/#/horario`), so it works on GitHub Pages and offline without server rewrites.
- **Weekly table:** Monday–Friday always shown; Saturday/Sunday only when they are study days or hold a session.
  On phones the table scrolls sideways inside its card; the page itself never scrolls horizontally.
- **Font:** Atkinson Hyperlegible, bundled with the app (no network request), chosen for legibility.

## Resources that could not be verified

- `https://claude.ai/artifact/XhAAcp1MxKFrR8wwHyqB9e` (Day 15) — private link; it needs a signed-in
  claude.ai account, so it could not be checked automatically.
- The other links were not opened from the build environment yet; they are kept exactly as given.
