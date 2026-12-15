<div align="center">

# Rookie: Learn Chess

Offline-first chess for mobile and web — learn fundamentals, practice against AI, review games, and play face-to-face on one device.

![Platform](https://img.shields.io/badge/Platform-Android%20%7C%20Web-7fa650?style=flat-square)
![Runtime](https://img.shields.io/badge/Runtime-Capacitor%206-1f1d1a?style=flat-square)
![Languages](https://img.shields.io/badge/Languages-EN%20%7C%20ID-e9e3d7?style=flat-square)

</div>

---

## Overview

**Rookie** is a fast, self-contained chess app that runs completely locally with zero accounts required. All game logic, AI search, audio cues, history storage, and match analysis happen on-device with automatic saving.

---

## Features

### Game Modes
- **2-Player Tabletop** — Choose **Face-to-Face** (dual rotated pieces, mirrored border coordinates, moving turn banner) or **Same Direction** (auto-rotating board).
- **Bot Arena** — Play as White, Black, or Random against five difficulty tiers (`Easy`, `Medium`, `Hard`, `Nightmare`, and `Mittens`).
- **Coach Gemini** — Live, spoiler-free in-game feedback with distinct move quality tiers (`Genius`, `Brilliant`, `Good Move`, `Mistake`, `Blunder`) and blunder recovery (**Redo Move** or **Continue Game**).
- **Learning Hub & Daily Puzzles** — 10 interactive lessons (23 guided steps) plus 3 daily tactical puzzles synced to local midnight.
- **Sandbox** — Custom board editor with rule modifiers, hybrid piece moves, and presets.

### Replay, Analysis & History
- **Match Commentator & Replay** — Chronological post-game replay with auto-play, move jumping, **Final Analytics** at checkmate, and **special-move arrows** whose colors match their exact evaluation label text (`Genius`, `Brilliant`, `Mistake`, `Blunder`) while leaving ordinary moves arrow-free.
- **Game History** — Automatic local match archiving with search, win/loss/draw chips, modern custom mode & date dropdowns, favorites, match details, and PGN export.
- **Import Game** — Paste PGN text or import `.pgn` files supporting both Classic Algebraic (`1. e4 e5 2. Nf3`) and Rookie's Modern notation (`1. e4(Pawn) e5(Pawn)`).

### Customization & Audio
- **Board Themes** — Classic Wood, Tournament Green, Ocean Blue, Minimal Dark, and Pixel.
- **Piece Sets** — Staunton (default), Modern, Pixel (24×24 pixel art), and Classic.
- **Board Options** — Live preview, toggleable coordinates, legal move dots, last-move highlight, animation speed, saved presets, and dark/light/system UI themes.
- **Local Audio & Exports** — Embedded offline audio effects, bilingual support (`EN` / `ID`), Classic or Modern PGN export, and auto-saved state via `localStorage`.

---

## Project Structure

```text
├── www/index.html               # Core Capacitor web app (engine, UI, audio, replay, history)
├── capacitor.config.json        # Capacitor 6 configuration
├── debug.keystore               # Persistent signing keystore fallback for CI debug APKs
├── android/app/src/main/res/    # Android launcher resources & adaptive icon assets
├── app/                         # Native Android / Compose project module
└── .github/workflows/build.yml  # Automated signed Android APK CI workflow
```

---

## Build & Persistent APK Signing

Android APKs are built via GitHub Actions (`.github/workflows/build.yml`) using Capacitor 6 with a **persistent signing identity** so future APKs install directly over previous builds without losing local progress:

- **Release signing (recommended):** Configure GitHub repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`.
- **Debug signing fallback:** If release secrets are not set, the workflow reuses the repository's persistent `debug.keystore` (or `debug.keystore.base64`) instead of generating a new random keystore per build.
- **Version increments:** Every CI run automatically increments `versionCode` and `versionName` while keeping `com.rookie.learnchess` unchanged.
- **Note on older APKs:** Any APK previously built before persistent signing was enabled used a one-off ephemeral key that cannot be recovered. Back up/export important PGN games before replacing an older ephemerally-signed install; all subsequent updates signed with the same persistent keystore will preserve data in-place.
