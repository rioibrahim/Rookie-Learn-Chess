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
- **Match Commentator & Replay** — Chronological post-game replay with auto-play, move jumping, and a **Final Analytics** summary at checkmate.
- **Game History** — Automatic local match archiving with search, win/loss/draw chips, mode & date filters, favorites, match details, and PGN export.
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
├── android/app/src/main/res/    # Android launcher resources & adaptive icon assets
├── app/                         # Native Android / Compose project module
└── .github/workflows/build.yml  # Automated Android Debug APK CI workflow
```

---

## Build

Android APKs are built automatically via GitHub Actions (`.github/workflows/build.yml`) using Capacitor 6, bundling `www/` with the configured app metadata and launcher icons.
