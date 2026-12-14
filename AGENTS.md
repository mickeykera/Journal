# Agent instructions for Journal

This is a React + TypeScript journaling app inspired by Apple's iOS Journal. It runs as a web app (Vite) with a Node.js + SQLite sync server, and builds to Android APK, iOS IPA, and Windows EXE via Capacitor and Electron.

## Key commands

- `npm run dev` — start dev server (web + sync API on port 3001)
- `npm run build` — build production web bundle to `dist/`
- `npm run start` — serve production build on port 3001
- `npm run typecheck` — run TypeScript type checking
- `npm test` — run multi-device SQLite sync & API test suite

## Stack

- React 19, TypeScript, Vite 6, Tailwind CSS v4
- Motion (Framer Motion) for animations
- Sonner for toasts, Base UI for accessible primitives
- Capacitor 7 for Android/iOS native builds
- Electron + electron-builder for Windows desktop
- Node.js `node:sqlite` sync server (`server/index.mjs`)

## Project structure

- `src/App.tsx` — root app, feed, composer, insights, account drawers
- `src/components/` — EntryCard, EntrySheet, InsightsSheet, AccountSheet, SavedLinksSection, MoodBloom, VoiceMemoPlayer
- `src/hooks/useJournalStore.ts` — Zustand-like store: sync, entries, attachments, auth, passcode
- `src/lib/api.ts` — API client (sync, export, profile, saved links, billing)
- `src/lib/idb.ts` — IndexedDB offline cache
- `src/lib/authExternal.ts` — Firebase + Supabase auth wrappers
- `src/lib/billing.ts` — Stripe Checkout client
- `src/lib/exportLocal.ts` — client-side on-device JSON export
- `src/data/` — feelings, prompts
- `server/index.mjs` — sync server (auth, sync, attachments, export, billing)
- `server/db.mjs` — SQLite schema + migrations
- `server/auth.mjs` — auth helpers, serializeUser
- `android/`, `ios/` — Capacitor native projects
- `electron/main.cjs` — Electron main process

## Design tokens

Palette lives in `src/index.css` (`--accent-solid`, `--bg-canvas`, `--text-primary`, etc.). Navy / white / electric-blue theme.

## CI

`.github/workflows/build-mobile.yml` builds Android APK, iOS IPA, and Windows EXE on push. Releases attach artifacts on `v*` tags.
