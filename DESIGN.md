---
name: Journal
description: A calm, iOS-inspired journaling sanctuary for talking through feelings, State of Mind check-ins, voice memos, and synced multi-device reflection.
colors:
  primary: "#4c3cd6"
  primary-dark: "#5344de"
  accent-text-light: "#4c3cd6"
  accent-text-dark: "#a398ff"
  accent-soft-light: "#ece9fc"
  accent-soft-dark: "#28234a"
  canvas-light: "#f4f3f8"
  surface-light: "#ffffff"
  surface-secondary-light: "#eceaf3"
  canvas-dark: "#0e0d14"
  surface-dark: "#191824"
  surface-secondary-dark: "#222030"
  ink-primary-light: "#17161f"
  ink-secondary-light: "#565366"
  ink-primary-dark: "#f4f3f8"
  ink-secondary-dark: "#a9a6ba"
  danger-solid-light: "#c42b3b"
  danger-solid-dark: "#c72f3f"
typography:
  display:
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif'
    fontSize: "2.375rem"
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: "-0.025em"
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", system-ui, sans-serif'
    fontSize: "1.1875rem"
    fontWeight: 600
    lineHeight: 1.28
    letterSpacing: "-0.015em"
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  editorial:
    fontFamily: '"New York", "Iowan Old Style", "Charter", ui-serif, Georgia, serif'
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.62
    letterSpacing: "0em"
rounded:
  md: "14px"
  lg: "22px"
  sheet: "26px"
  pill: "9999px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "#ffffff"
    rounded: "{rounded.pill}"
    padding: "10px 18px"
  card-entry:
    backgroundColor: "{colors.surface-light}"
    rounded: "{rounded.lg}"
    padding: "20px"
  chip-filter:
    backgroundColor: "{colors.surface-secondary-light}"
    textColor: "{colors.ink-secondary-light}"
    rounded: "{rounded.pill}"
    padding: "6px 14px"
---

# Design System: Journal

## Overview

**Creative North Star: "Quiet Tactile Sanctuary"**

Journal pairs Apple iOS Journal’s calm material hierarchy with direct, low-friction emotional honesty. Surfaces stay quiet and warm so personal thoughts, voice memos, and photos hold visual priority while navigation, filters, and sheets recede into translucent blurred chrome.

**Key Characteristics:**
- Translucent floating headers and mobile bottom compose capsule over continuous grouped surfaces
- Indigo-violet primary accent reserved strictly for active controls, selection, and primary compose/save actions
- Full Light and Dark appearance parity with WCAG AA/AAA verified contrast ratios across text and semantic State of Mind badges
- Interruptible velocity-aware sheets (`@base-ui/react/drawer`) with background indent scaling and `prefers-reduced-motion` support

## Colors

A restrained lavender-tinted neutral architecture anchored by a single iOS-inspired indigo accent and a five-tier State of Mind spectrum.

### Primary
- **Journal Indigo** (`#4c3cd6` light / `#5344de` dark fill, `#a398ff` dark text): Used for primary actions (`New Entry`, `Done`), active filter pills, streak indicators, and focus rings.

### Secondary
- **State of Mind Valence Spectrum** (five semantic pairs from Very Unpleasant slate-indigo through Neutral sage-teal to Very Pleasant marigold-coral): Always paired with an explicit valence label and organic `MoodBloom` SVG mark, never relying on color alone.

### Neutral
- **Light Surfaces** (`#f4f3f8` canvas, `#ffffff` elevated card, `#eceaf3` secondary container)
- **Dark Surfaces** (`#0e0d14` canvas, `#191824` elevated card, `#222030` secondary container)
- **Ink** (`#17161f` / `#565366` light; `#f4f3f8` / `#a9a6ba` dark)

### Named Rules
**The One Accent Rule.** Journal Indigo marks primary intent and active state only; cards, prompts, and insights remain calm neutrals or gentle soft tints.
**The Semantic Separation Rule.** Text danger uses `--danger-text` while solid destructive buttons use `--danger-solid` so white button labels preserve ≥ 5.3:1 contrast in both Light and Dark themes.

## Typography

**Display & UI Font:** System UI / SF Pro stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", "Segoe UI", system-ui, sans-serif`)
**Editorial Prompt & Optional Writer Font:** New York / Charter serif stack (`"New York", "Iowan Old Style", "Charter", ui-serif, Georgia, serif`)

### Hierarchy
- **Display** (700, `2.125rem`–`2.375rem`, line-height `1.12`, tracking `-0.025em`): Main `Journal` header title.
- **Title** (600, `1.125rem`–`1.1875rem`, line-height `1.28`, tracking `-0.015em`): Entry card titles and sheet headers.
- **Body** (400, `1rem`, line-height `1.6`, measure `66ch`): Entry prose and sheet inputs (`16px` floor prevents iOS focus zoom).
- **Label & Numeric** (600, `0.75rem`–`0.875rem`, `tabular-nums`): Date headers, word counts, audio timers, streak counters, and filter pills.

## Layout

Centered reading column (`max-width: 48rem`) with generous vertical rhythm (`32px` between day groups, `14px` between entry cards within a group). Mobile collapses the primary compose action and quick tools into a floating bottom capsule dock inside `env(safe-area-inset-bottom)`.

## Elevation & Depth

Light mode uses layered `oklch(0 0 0 / 0.06)` ring + soft vertical shadow with `border: 1px solid transparent` for forced-colors resilience; dark mode replaces drop shadows with `1px` `oklch(1 0 0 / 0.085)` hairline rings. Floating chrome uses `backdrop-filter: blur(22px) saturate(180%)` with solid fallbacks under `prefers-reduced-transparency`.

## Shapes

Concentric rounded language: `22px` entry cards containing `14px` inset photo grids (`content-image` 1px pure black/white outline) and `9999px` pill buttons/chips. Bottom sheets use `26px` top corner radius on mobile and `24px` centered modal cards on desktop.

## Components

### Buttons
- **Primary:** Pill radius (`9999px`), Journal Indigo solid fill, `150ms` press scale to `0.96` (`:not(:disabled):active`).
- **Icon / Toolbar:** Minimum `40px`–`44px` hit areas, `user-select: none`, `touch-action: manipulation`, hover states gated under `@media (hover: hover) and (pointer: fine)`.

### Entry Composer Sheet
- Swipe-to-dismiss mobile drawer / centered desktop sheet using `@base-ui/react/drawer` with `Drawer.Indent` background scale-back, bottom floating attachment capsule, and inline State of Mind / Prompt / Voice Memo / Place panels.

## Do's and Don'ts

### Do:
- **Do** pair State of Mind valence colors with text labels and the `MoodBloom` SVG mark.
- **Do** suppress CSS transitions briefly via synchronous style flush during Light/Dark theme swaps.
- **Do** enforce `16px` minimum input font size and `overscroll-behavior: contain` inside sheets.

### Don't:
- **Don't** gate local-host sync solely on `navigator.onLine`, or block keyboard shortcuts with entrance delays.
- **Don't** apply `user-select: none` to body text or journal entries.
- **Don't** leave `:hover` styles ungated on touch screens.
