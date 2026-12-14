# Gestor de estudio

Personal, offline-first PWA to run a 14-session study plan before a technical interview
(React, TypeScript, Node crawlers, Rust, SQL, tests and technical English).
The UI is in Spanish; code, commits and this README are in English.
Everything is stored on the device: no backend, no account.

## Features

- **Hoy**: start now / start at, live re-projected schedule (status line, projected end, daily-limit warning,
  pause, finish block, compress breaks), due-cards counter, calendar notices with undo.
- **Automatic rescheduling** of lost days (cascade, partial days as recovery, half-day handling, deadline margin,
  extra Saturdays / merge / new deadline, undo and history).
- **Horario**: weekly timetable by block type, tap a block for its detail (objective, ordered resources with
  checkboxes, study method checklist, Pomodoro, notes, cards).
- **Pomodoro** per block: cycles that add up to the block, real-clock timer, chime/vibration/notification, wake lock.
- **Tarjetas**: simplified SM-2, Anki-compatible CSV export/import.
- **Simulacro**: editable question bank, 90 s recorded answers, 4-criterion rubric, full 45-minute session, history.
- **Cierre del día**: explain from memory by text (300 chars), voice (90 s) or handwriting (S Pen canvas);
  self-assessment; weak topics → suggested cards + 10-minute reinforcement. Learning journal, error log, weekly view.
- **Progreso**, final preparation checklist, **Ajustes** (Pomodoro, daily limit, deadline, extra Saturdays,
  sound/vibration/notifications, theme) and full **JSON backup** including audio and drawings.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
```

## Test

```bash
npm test           # Vitest, single run (domain logic + screens)
npm run test:watch
npm run build      # type-check (strict) + production build with service worker
npm run preview    # serve the production build on http://localhost:4173
npx oxlint         # lint
```

The PWA icons are generated from `public/icon.svg` with `npx pwa-assets-generator` (config in `pwa-assets.config.ts`).

## Deploy to GitHub Pages (free)

The workflow `.github/workflows/deploy.yml` runs the tests, builds and publishes on every push to `main`.

1. On GitHub, create an **empty public** repository named `gestor-estudio` (no README, no license).
   Free GitHub Pages needs a public repository. Only the code is public; your study data never leaves the phone.
2. In this folder:
   ```bash
   git branch -M main
   git remote add origin https://github.com/<your-user>/gestor-estudio.git
   git push -u origin main
   ```
   (With the GitHub CLI you can do steps 1–2 in one go: `gh repo create gestor-estudio --public --source=. --push`,
   after `git branch -M main`.)
3. In the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. Open the **Actions** tab and wait for "Deploy to GitHub Pages" to turn green. If it ran before step 3 and failed,
   press **Re-run all jobs**.
5. The app is live at `https://<your-user>.github.io/gestor-estudio/`.

Every later `git push` publishes a new version. The installed app updates itself in the background; close it
and open it again to use the new version.

## Install on the Samsung S24 (Chrome, Android)

1. Open Chrome on the phone and go to `https://<your-user>.github.io/gestor-estudio/`. Let it load completely once
   (it needs internet the first time to save itself for offline use).
2. Tap the **⋮** menu → **Agregar a la pantalla principal** → **Instalar** (Chrome may also show an "Instalar app" banner).
3. Open **Estudio** from the home screen. It runs full screen, like an app.
4. Permissions are asked the first time they are needed: **notificaciones** when you start the first Pomodoro focus
   (or from Ajustes → Avisos → Activar notificaciones) and **micrófono** the first time you record.
5. Check offline mode: open the app once, turn on **airplane mode**, close the app completely and open it again
   from the icon. Everything works; only resource links (and the optional voice transcription) need internet.
6. Optional, for more reliable Pomodoro alerts: Ajustes de Android → Aplicaciones → Chrome → Batería →
   **Sin restricciones**. Even so, Android freezes web apps while the screen is locked, so an alert can arrive when
   you unlock (the timer itself never drifts). During focus the app keeps the screen on.
7. **Back up**: all data lives in Chrome's storage on the phone. Clearing Chrome's data or uninstalling deletes it.
   Use **Más → Ajustes → Copia de seguridad → Exportar todo** regularly and keep the file in Drive.

## Sync between laptop and phone

The app can share its data between devices through a small server in `sync/`
(a Cloudflare Worker with one Durable Object per "space"; free plan).

- **Pairing:** Más → Sincronizar dispositivos → *Crear espacio con este dispositivo* on the device that already has
  your data. Then scan the QR code (or open the link) on the other device and choose
  *Vincular y usar los datos del otro dispositivo*. The link contains the space key: anyone with it can read and change
  your data, so keep it private. There are no accounts.
- **What syncs:** every persisted store (calendar, jornadas and their logs, Pomodoro in progress, cards, closures, journal,
  mock interviews, study notes and settings). Audio recordings and handwritten pages stay on the device that made them.
- **Live:** changes travel over a WebSocket, so a Pomodoro started on the laptop shows the same countdown on the phone.
  Offline changes are kept and uploaded on reconnect; if both devices changed the same store while apart, the most recent
  change wins for that store.
- **Notifications:** each device can turn on *Recibir avisos en este dispositivo* (Web Push). The app computes the
  upcoming events (end of focus, end of break, block time up, next block starts) from the shared state and sends them to
  the server, which notifies every subscribed device at that time with a Durable Object alarm, even if the app is closed.
  The device in front only plays sound and vibration, so the notification does not appear twice.

### Server (`sync/`)

```bash
cd sync
npm install
npm test                 # Web Push encryption/VAPID and schedule rules
npm run vapid            # once: creates the VAPID keys (.vapid-private.json and .dev.vars are git-ignored)
npx wrangler dev         # local server on http://localhost:8787 (the app's .env.development points here)
npx wrangler login       # once
npx wrangler secret put VAPID_PRIVATE_JWK < .vapid-private.json
npx wrangler deploy
```

The deployed address is set in `.env.production` (`VITE_SYNC_URL`). Allowed browser origins are in `sync/wrangler.jsonc`.

## Project layout

```
src/
  data/        plan.ts (typed plan), calendar.ts (days off, half day, start), study methods, question bank, checklist
  domain/      pure, unit-tested logic: time, calendar, schedule projection, rescheduling, Pomodoro,
               SM-2, CSV, mock interview, closure validation, journal/weekly, stats
  store/       Zustand stores persisted to localStorage (thin shells over domain functions)
  storage/     IndexedDB (audio recordings, handwritten pages)
  lib/         browser side effects: alerts, downloads, backup, Pomodoro event handling
  hooks/       clock, wake lock, recorder, speech transcript, calendar sync, theme
  components/  shared UI (Pomodoro panel, canvas, recorder, forms)
  screens/     one component per screen (+ UI tests)
public/        icons and the service-worker notification handler
```

Rule of thumb: anything that can break (dates, schedules, timers, rescheduling, intervals, validation) lives in
`src/domain/` as pure functions that receive `now` as an argument, and has unit tests.

## Decisions

- **Time zone:** America/Santo_Domingo is UTC-4 all year, so the app uses a fixed offset
  (`src/data/calendar.ts`) instead of the device time zone. Dates are stored as `YYYY-MM-DD`
  and times as minutes since local midnight.
- **Project folder:** the app lives in `Estudio/gestor-estudio/`.
- **Start date:** the plan starts on **Mon 2026-12-14** (moved from Fri Dec 11 at the user's request). Every jornada moved
  one study day later than in the JSON: Día 1 Dec 14, Día 2 Dec 15, Día 3 Dec 16, Día 4 Dec 17, Día 5 Dec 18,
  Días 6–8 Dec 21–23, Días 9–11 Dec 28–30, Día 12 Jan 3, Días 13 y 14 Jan 4, Día 15 Jan 5. These are the "original" dates
  the app compares against.
- **Dec 16 (half day, 180 min):** Día 3 (360 min) now falls on it. As chosen by the user ("media jornada partida"),
  Día 3 keeps only its Teoría on Dec 16; Práctica, Proyecto and Repaso run as recovery at the start of Día 4 on Dec 17,
  which becomes a long day (about 7 h of study). The schedule shows those blocks labelled "Recuperación · Día 3".
- **Deadline:** default is **Wed 2027-01-06** (the interview date is announced from Jan 5).
  This gives 1 spare study day (Jan 6) after the last session.
- **Plan size:** the JSON has 14 sessions ("Días 13 y 14" are merged on Jan 3; the last one is labelled "Día 15").
- **Ids:** days, blocks and resources get stable ids (`d01`, `d01-b1`, `d01-r1`) so saved progress survives updates.
- **Resource titles** are deduced from each URL. No resource was added, removed or reordered.
- **Suggested time per resource** is an estimate: the day's theory minutes split evenly across its resources,
  rounded to 5 min (minimum 10). It is not part of the original plan.
- **"Al terminar debo poder…"** is built from the block's own title/description with one fixed sentence per block type.
- **Router:** `HashRouter` (`/#/horario`), so it works on GitHub Pages and offline without server rewrites.
- **Schedule as an agenda:** each block is as tall as it lasts, so breaks and lunch show as gaps, with a line at the
  current time. On phones: a strip with the 7 days of the week and the selected day below. On wide screens: the week's
  days side by side on one hour axis (Saturday/Sunday only when they are study days or hold a session). Hoy uses the same view.
- **Visual design ("Cuaderno + Caribe", chosen by the user from three proposals):** clean light base with navy ink and a
  turquoise accent; blocks in soft sky blue (Teoría), mint (Práctica), coral (Proyecto) and mango (Repaso), with a matching
  dark theme. Headings and numbers use Space Grotesk, body text Atkinson Hyperlegible; both are bundled for offline use.

### Live schedule (Today screen)

- `projectSchedule(day, log, now)` in `src/domain/schedule.ts` re-anchors the day on the real start time,
  finished blocks and pauses. Durations and breaks are kept.
- The block in progress never ends before "now": if it runs over, the rest of the day moves with it.
- A pause that starts inside a block lengthens that block; inside a break, it lengthens the break.
- "Vas X tarde / a tiempo / adelantada" compares the projected end with the planned end
  (same blocks, planned start). ±1 min counts as on time.
- "Comprimir pausas" turns every break longer than 15 min that has not ended yet into 15 min. Switching it off restores them.
- Days other than today are never recalculated; they show the planned times.
- The daily limit warning uses 20:00 by default (configurable in Settings).

### Lost days and rescheduling (`src/domain/reschedule.ts`)

- A past date is checked once (the app remembers the last processed date). The check runs on app open
  and whenever the local date changes while the app is open.
- **Lost day** (no start time, no finished block, no checked resource): the jornada moves to the next study day,
  **never earlier than today**. Following jornadas move only as far as needed, so a spare study day
  (e.g. Jan 5, an extra Saturday) absorbs the shift instead of moving everything.
- **Partial day**: unfinished blocks become "recuperación" at the start of the next jornada; the notice offers
  Aceptar / Elegir otra fecha / Deshacer. If it was the last jornada, it stays pending and can be moved by hand.
- **Reduced-capacity day (Dec 16, 180 min)**: a jornada that lands there keeps the longest prefix of blocks that fits;
  the rest goes as recovery to the next jornada. The notice is marked for review (Aceptar / Deshacer) and the cut is
  visible in the schedule before the day arrives. Full days are never trimmed: recovery makes them longer
  (no chain reaction), and the daily-limit warning tells you when it is too long.
- **Deadline**: if a cascade would push any jornada past the deadline, nothing is applied. The Today screen shows
  the three options (extra Saturdays, merge two jornadas, change the deadline) plus "Mover igualmente".
- **Merges** join two consecutive future jornadas (the second one's blocks are appended to the first one).
  Pairs with optional content (AWS, Terraform, OpenSearch) are proposed first; the final jornada is never merged.
- **Undo** is available for the most recent change only (like an undo stack). It restores where the jornadas were;
  settings such as extra Saturdays or the deadline stay as they are. An undone lost day is not moved again:
  it shows as pending with a "Mover a otra fecha" button.
- **Margin** = study days from today to the deadline (inclusive) minus jornadas still ahead.
- A day only counts as completed after the day closure. With every block done and no closure,
  it is "pendiente de validar" and never moves.

### Pomodoro (`src/domain/pomodoro.ts`)

- `splitCycles` fills the block with full focus+break cycles; the leftover becomes a final shorter focus
  (no break after it). A leftover under 10 min is added to the previous focus instead.
  With 50/10: 120 → 50·10·50·10, 150 → 50·10·50·10·30, 125 → 50·10·55·10. A test checks that the phases
  add up exactly for every duration from 1 to 300 min and several configurations.
- The timer state is made of timestamps (`phaseStart`, `pausedMs`), and every read takes `now`.
  It is saved to localStorage, so a reload or a locked screen does not lose or skew it; on return,
  `tick` closes every phase that ended meanwhile.
- After a focus the break starts automatically; after a break the timer waits for the next goal
  ("¿Qué voy a lograr en estos N minutos?", optional) and a tap on "Empezar enfoque".
- "¿Lo logré? Sí / A medias / No" is asked during the following break (or later, until answered).
- Real focus minutes are stored on the jornada (`focus` events) for statistics; a skipped focus counts the minutes done.
  A Pomodoro focus also counts as activity for the lost-day check.
- Pausing the Pomodoro pauses the day (and vice versa from Today) when the jornada is today and started,
  so pauses feed the schedule recalculation.
- Only one Pomodoro runs at a time; starting another block's Pomodoro replaces it (the screen warns first).
- Alerts: a chime generated with Web Audio (no file, works offline), vibration, and a system notification
  (permission is requested on the first "Empezar enfoque"). On Android, notifications are shown through the
  service worker, so they work in the installed PWA. The screen stays on during focus (Screen Wake Lock API).
- Limitation: when the phone is locked the browser freezes JavaScript, so the alert sounds when you come back,
  not at the exact second. The Wake Lock avoids this during focus as long as the app stays in front.
- Break suggestions never involve the phone or social media.

### Study tools and progress

- Resource checkboxes are stored on the jornada that owns the resource (a recovery block shows the resources of its
  original day). Checking a resource is an activity signal; ticking study steps and writing notes are not.
- Study steps and notes are keyed by the original block id, so they follow a block when it moves as recovery.
- Notes save 0.5 s after you stop typing, and immediately when the field loses focus.
- **Phases** are not in the original plan; they are grouped by topic: TypeScript (days 1–2), React/Tailwind/tests (3–5),
  HTTP/SQL/scraping (6–9), Rust/Axum/API (10–12), integration and mock interview (13–15).
- **Progress** counts finished blocks (recovery copies count for the original block). A jornada counts as completed
  only after the day closure.
- **Real hours** are shown two ways: time in finished blocks (real start to "Terminé", minus pauses) and focus
  minutes measured with the Pomodoro.
- **Streak**: consecutive study days with any activity, counting back from today. Days off and weekends neither add
  nor break it; today without activity does not break it until the day is over.

### Flashcards (`src/domain/sm2.ts`, `src/domain/csv.ts`)

- Simplified SM-2: ease starts at 2.5 (minimum 1.3). "Bien" gives 1 day, then 3 days, then interval × ease;
  "Difícil" ×1.2 and ease −0.15; "Fácil" 3 days for a new card, otherwise ×ease×1.3 and ease +0.15;
  "Otra vez" resets the card (ease −0.2) and shows it again at the end of the same session.
  The first steps are shorter than classic SM-2 (1 and 6 days) because the plan lasts about three weeks.
- Each grade button shows the interval it would give.
- Cards can be linked to a day and block; the Block detail has a quick "Añadir tarjeta" form.
- **Anki export**: CSV with Anki's header lines (`#separator:Comma`, `#html:false`, `#tags column:3`),
  columns Front, Back, Tags (`gestor-estudio dia-1 teoria`). In AnkiDroid: *Import* → choose the file.
- **Import** accepts comma, semicolon or tab files; uses the first two columns; skips rows without both sides
  and cards that already exist with the same front and back. Imported cards start as new cards (due today).

### Mock interview (`src/domain/mock.ts`)

- Default bank: 20 technical questions (React, TypeScript, HTTP, SQL, scraping, Rust, debugging, PRs),
  8 behavioral and 8 in English. Everything is editable; "Restaurar" brings the defaults back and keeps
  the questions you added (edits to default questions are lost on restore).
- Drawing avoids the last 10 answered questions when possible.
- The 90-second timer does **not** cut the recording: at 0 it chimes/vibrates and shows the overtime in red,
  so the "Tiempo" criterion has something to judge.
- Recordings use `MediaRecorder` (WebM/Opus on Chrome Android) and are stored in IndexedDB; the history keeps
  a copy of the question text so editing the bank does not change past answers. If the microphone is not
  available, "Responder sin grabar" keeps the timer and the rubric.
- Full session: 8 questions (1 behavioral, 4 technical, 1 behavioral, 2 English) with a 45-minute clock.
- Progress compares the average of your first 5 answers with your last 5, per criterion.

### Day closure, journal and errors (`src/domain/closure.ts`, `src/domain/journal.ts`)

- "Cerrar el día" appears when every block of the jornada is finished. A day counts as **completed only after the closure**.
- Guide questions: one per block from fixed templates by block type (using the block's title and description), plus
  "what can't you explain yet?". 3 to 5 questions; editable.
- Minimum (any one is enough): **300 characters** written (surrounding spaces not counted), **90 seconds** of audio
  (all saved recordings added up), or **one handwritten page with ink**. Also required: a 1–5 self-assessment for
  every topic and the day's energy. Focus hours and the English sentence are optional (focus hours can be filled
  from the measured block time with one tap). The app never grades the content.
- Recording: record, pause, listen and re-record before saving; several recordings can be kept. Optional live
  transcription with the Web Speech API (`es-DO`); it never affects validation. On Chrome Android it usually needs internet.
- Handwriting: pointer events (finger or S Pen with pressure), 4 colors, 3 widths, eraser, undo, several pages.
  Strokes are stored in normalized coordinates and each page is saved as a PNG in IndexedDB after every stroke,
  so nothing is lost if you leave. Undo covers the strokes of the current session; older pages can be cleared.
- Topics rated 1 or 2: one **suggested card** each (front "Explica sin mirar: <topic>", back = block description),
  editable and only added when you approve; and **one 10-minute reinforcement block** with all weak topics at the
  start of the next jornada after today (closing again replaces it).
- The draft is saved as you go (texts in localStorage, audio and images in IndexedDB).
- Error log: date, topic (with suggestions from earlier topics), what failed, cause, fix; filter by topic; "Convertir en tarjeta".
- Weekly view: real hours, Pomodoro focus, average energy, closed days, weakest topics (lowest self-assessments
  and topics with most errors), grouped by the jornadas' current dates.
- Final checklist (Progress screen): items taken from the plan's deliverables (Docker, tests, clippy, READMEs, PRs, logs,
  mock interviews, live coding, demo, questions for the interviewer, cards). Manual checkboxes with hints from app data.

### PWA, settings and backup

- `vite-plugin-pwa` generates a Workbox service worker that precaches the whole app (JS, CSS, fonts, icons),
  so it opens in airplane mode. Verified locally: after one visit, the app loaded with the server stopped.
  Notification taps focus the app (`public/sw-notifications.js`).
- Routing uses `HashRouter` and a relative `base`, so the same build works under `/gestor-estudio/` on GitHub Pages.
- Theme: "Como el teléfono" (default), light or dark; applied before the first paint to avoid a flash.
- Backup: one JSON file with every `gestor-estudio:*` localStorage entry plus all audio and images as base64.
  Import validates the file, shows a summary and asks for confirmation; it **replaces** all data on the device.
- Turning extra Saturdays off does not move jornadas that were already placed on a Saturday.

## Known limitations

- Web apps cannot run timers while Android has the screen locked; alerts fire when you return (see install step 6).
- Live transcription (Web Speech API) depends on Chrome and usually needs internet; it is optional.
- S Pen pressure, microphone recording and notifications were tested with simulated browser APIs only;
  check them once on the phone.
- `npm audit` reports 4 moderate advisories in `minimatch` pulled by `workbox-build` (vite-plugin-pwa).
  They affect the build tool only, not the app that runs on the phone; the suggested fix downgrades the plugin.

## Resources that could not be verified

- `https://claude.ai/artifact/XhAAcp1MxKFrR8wwHyqB9e` (Day 15) — private link; it needs a signed-in
  claude.ai account, so it could not be checked automatically.
- The other links were not opened from the build environment; they are kept exactly as given in the plan.
