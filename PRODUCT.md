# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Responsive Web App, Mobile PWA, and native Android (`.apk`) / iOS (`.ipa`) mobile builds using React, TypeScript, Vite, Tailwind CSS v4, Motion, Sonner, Base UI, Capacitor 7, and a Node.js + SQLite (`node:sqlite`) sync server.

## Users

People looking for a private, calm, Apple iOS Journal-inspired daily space to talk through their feelings, track emotional patterns, and reflect across their laptop and phone on the same account.

## Product Purpose

Provide a tranquil, tactile journaling experience modeled on iOS Journal where users can express their feelings in words, voice memos, photos, and State of Mind check-ins—backed by a real database that syncs entries, attachments, and privacy lock settings across devices.

## Positioning

Combines iOS Journal's calm material language, guided reflection prompts, and State of Mind emotional check-ins with local-first offline resilience, real SQLite database sync across devices, and privacy passcode protection in any browser or installed PWA.

## Operating Context

Used morning, evening, or mid-day in quiet moments on desktop or mobile phone (installed PWA or browser). Supports automatic Light and Dark modes, fast capture via floating `+` composer, offline drafting via IndexedDB queued for sync, and quick privacy locking when stepping away.

## Capabilities and Constraints

- Rich chronological journal feed grouped by date with search, favorites/bookmarks, and category filters (Reflections, Moods, Photos, Voice Notes).
- Entry composer sheet with State of Mind valence spectrum (-1 to +1), emotion tags, life context tags, guided reflection prompts, photo attachments, live voice memo recording & playback, and place labels.
- Insights & Streaks header + dedicated Insights drawer tracking writing streaks, weekly cadence, total entries/words, calendar activity heatmap, and emotional patterns.
- Multi-device account authentication (`email` + `password`) backed by SQLite (`data/journal.db`) with delta sync, Server-Sent Events live updates across open devices, IndexedDB offline cache, and JSON/Markdown export.
- Passcode privacy lock (4-digit PIN, configurable auto-lock timer, instant Lock button) synced per account.
- Strict WCAG 2.2 AA accessibility, keyboard navigation, reduced-motion support, and mobile-native touch/safe-area ergonomics.

## Brand Commitments

- Reference product: Apple iOS Journal (visual warmth, translucent materials, indigo-violet accent, State of Mind organic bloom, bottom capsule composer toolbar, Insights & streaks).
- Automatic Light & Dark appearances matching iOS system comfort.

## Product Principles

1. **Zero-friction emotional honesty:** Opening the composer and naming a feeling takes one tap, never buried under admin chrome.
2. **Calm, private sanctuary:** Privacy lock, soft contrast, and quiet typography keep focus on personal thoughts.
3. **Device continuity:** Entries, moods, photos, and voice notes written on a phone appear on desktop immediately via account database sync.
4. **Patterns without pressure:** Streaks and State of Mind insights illuminate feelings gently without noisy gamification.
