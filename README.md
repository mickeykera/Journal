# Journal

> A calm, private sanctuary for your daily reflections — inspired by Apple's iOS Journal. Write your feelings, track your mood, capture photos and voice notes, and sync everything across your phone and desktop.

[![GitHub release](https://img.shields.io/github/v/release/mickeykera/Journal?include_prereleases&label=Latest%20Release)](https://github.com/mickeykera/Journal/releases)
[![Android APK](https://img.shields.io/badge/Platform-Android-green?logo=android)](https://github.com/mickeykera/Journal/releases)
[![iOS IPA](https://img.shields.io/badge/Platform-iOS-blue?logo=ios)](https://github.com/mickeykera/Journal/releases)
[![Windows EXE](https://img.shields.io/badge/Platform-Windows-blueviolet?logo=windows)](https://github.com/mickeykera/Journal/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-6-yellow?logo=vite)](https://vitejs.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?logo=tailwindcss)](https://tailwindcss.com/)

---

## ✨ What it is

Journal is your personal, iOS-inspired journaling app — a quiet space to unpack your thoughts, name your feelings, and look back at the patterns that shape you. Built for calm, privacy, and continuity across every device you own.

| What you can do | How it feels |
|---|---|
| Write daily entries with rich text | One tap to open the composer, never buried under admin chrome |
| State of Mind check-ins | A valence spectrum from heavy to light, like iOS Journal |
| Add emotion tags & context labels | Capture the texture of your day in one glance |
| Take photos & record voice memos | Attach media directly to any entry |
| Guided reflection prompts | Thoughtful questions when you don't know where to start |
| Insights & Streaks | Calendar heatmap, writing streaks, emotional patterns |
| Passcode privacy lock | 4-digit PIN with auto-lock timer, synced per account |
| Multi-device sync | Write on your phone, read on your desktop — same account |
| Offline-first | Drafts saved locally via IndexedDB, sync when you're back online |
| Export your data | Download your entries as JSON or Markdown, anytime |

---

## 📱 Get the app

### Install from releases

Download the build for your device from [GitHub Releases](https://github.com/mickeykera/Journal/releases):

- **Android** — `Journal-debug.apk` (sideload) or `Journal-release.apk` (signed)
- **iOS** — `Journal.ipa` (install via Xcode, AltStore, or similar)
- **Windows** — `Journal-Windows-EXE` (desktop app)

### Run from source

```bash
# Clone the repo
git clone https://github.com/mickeykera/Journal.git
cd Journal

# Install dependencies
npm install

# Start the dev server (web + sync API)
npm run dev

# Open http://localhost:3001 in your browser
```

Build the production web bundle:

```bash
npm run build
npm run start   # serves dist/ on port 3001
```

---

## 🎨 Design

Journal follows Apple's design language translated for the web:

- **Translucent chrome** — toolbar and composer float over your content with backdrop blur
- **Safe-area ergonomics** — respects notches, home indicators, and dynamic island
- **Reduced motion** — honors `prefers-reduced-motion` with gentle cross-fades
- **Navy / White / Electric Blue** — calm canvas, bold accents, crisp typography
- **Auto Light / Dark** — matches your system appearance

More details in [`DESIGN.md`](DESIGN.md).

---

## 🔐 Privacy & sync

- **Local-first** — every entry lives in IndexedDB on your device first
- **SQLite sync server** — your account database syncs entries, attachments, moods, and passcode lock across devices
- **Delta sync** — only changes are pushed and pulled, so it's fast even on slow connections
- **SSE live updates** — open devices stay in sync in real time
- **4-digit passcode lock** — instant privacy lock with configurable auto-lock timer
- **Export your data** — download your journal as JSON or Markdown from Account & Privacy

### Sign-in options

- **Email & Password** — native account backed by SQLite
- **Firebase** — sign up / sign in with Firebase Authentication
- **Supabase** — sign up / sign in with Supabase Auth

External identities (Firebase / Supabase) are mapped to your Journal sync account so everything stays in one place.

---

## 🚀 Monetization

Journal is free to use. A **Go Pro** option unlocks extra entries, themes, and sync capacity via Stripe Checkout. Set `STRIPE_SECRET_KEY` and `STRIPE_PRO_PRICE_ID` on the server, and `VITE_STRIPE_PUBLISHABLE_KEY` on the client, to enable it.

---

## 📦 CI / CD

GitHub Actions builds on every push:

| Job | Artifact | OS |
|-----|----------|-----|
| `build-android` | Android APK (debug + signed release) | `ubuntu-latest` |
| `build-ios` | iOS IPA (signed or unsigned) | `macos-latest` |
| `build-windows-exe` | Windows desktop EXE | `windows-latest` |
| `release` | Attaches all artifacts to a GitHub Release (on `v*` tags) | `ubuntu-latest` |

Signed iOS and Android releases require secrets in your repo settings:
- `IOS_BUILD_CERTIFICATE_BASE64`, `IOS_P12_PASSWORD`, `IOS_PROVISION_PROFILE_BASE64`, `IOS_TEAM_ID`
- `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`

Without those, unsigned/debug artifacts are still produced automatically.

---

## 🛠️ Contributing

We welcome contributions! Please see [`CONTRIBUTING.md`](CONTRIBUTING.md) for how to get started.

1. Fork the repo
2. Create a feature branch (`git checkout -b feature/your-feature`)
3. Commit your changes (`git commit -m "feat: your message"`)
4. Push to the branch (`git push origin feature/your-feature`)
5. Open a Pull Request

---

## 📄 License

Journal is [MIT licensed](LICENSE).

---

<div align="center">
  <sub>Built with care for quiet minds everywhere.</sub>
</div>
