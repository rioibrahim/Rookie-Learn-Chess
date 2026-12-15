<div align="center">

# Rookie: Learn Chess

**A focused chess app for learning, playing, and reviewing — on your own terms.**

[![Android](https://img.shields.io/badge/Android-Capacitor-7fa650?style=flat-square)](#run-the-app)
[![Web](https://img.shields.io/badge/Platform-Web-1f1d1a?style=flat-square)](#run-the-app)
[![Languages](https://img.shields.io/badge/Languages-English%20%7C%20Bahasa%20Indonesia-e9e3d7?style=flat-square)](#personalization)

</div>

Rookie brings chess fundamentals, daily tactics, local-engine opponents, custom positions, and post-game analysis into one responsive interface. It runs in a browser and is packaged for Android with Capacitor. No account is needed: your profile, settings, progress, and match archive are stored in the browser on your device.

> **Runtime note:** the chess rules library is loaded from a CDN. A network connection is needed when the app loads unless that resource is already cached by your browser. Rookie does not sync local data to a server.

## In-game preview

The illustration below shows the core board-and-controls experience. Board position, labels, and controls are representative; the live interface adapts to screen size and the selected mode.

![Illustrative Rookie gameplay preview: chessboard, turn status, move controls, and mode navigation](docs/gameplay-preview.svg)

## What you can do

### Play

- **Two-player chess:** play over the board with another person. Choose **Face-to-Face**, which turns the board toward the side to move, or **Same Direction**, which keeps both players oriented the same way.
- **Play against a bot:** choose White, Black, or a random side, then select one of five local difficulty profiles: **Easy**, **Medium**, **Hard**, **Nightmare**, or **Mittens**. The search runs in a Web Worker where supported, with an asynchronous fallback.
- **Bot vs Bot:** configure a difficulty for each side and watch a complete game. This mode supports the app’s selectable time controls.
- **Coach Gemini:** play a regular game with move-by-move coaching. Rookie evaluates positions locally, labels moves from **Genius** and **Brilliant** through **Mistake** and **Blunder**, and can offer a suggested move. A serious blunder can be undone or accepted so play can continue. Despite the feature name, this repository does not connect to a Gemini API; the coaching and evaluation run in the app.
- **Sandbox:** set up a position and play both sides with custom movement rules. The sandbox is a local two-player mode; a sandbox bot opponent is not available.

Standard chess modes enforce legal moves, check, checkmate, stalemate, castling, en passant, and promotion. The sandbox can override movement and check rules. Select a piece to see its legal destinations, or drag it to a square. Use the move list to follow the current game.

### Learn

The **Learning Hub** contains ten interactive lessons with 23 guided positions, grouped into four themes:

1. **Piece mastery and special rules** — pawn movement and promotion, rook and bishop movement, knights, queens and kings, castling, and en passant.
2. **Opening principles** — controlling the center, developing pieces, and king safety.
3. **Tactical motifs** — forks, double attacks, pins, and skewers.
4. **Endgames and strategy** — basic rook and queen checkmates, open files, and outposts.

Each exercise starts from a prepared position and asks for a particular idea. Correct moves reveal an explanation and mark the step complete. Hints progress from a conceptual clue to highlighting the piece and destination, then a full explanation. Progress is retained locally.

### Solve daily puzzles

The **Daily Puzzles** feature serves three puzzles per device-local day, in an unlock sequence:

| Level | Difficulty | Typical challenge |
| --- | --- | --- |
| 1 | Easy | Find a checkmate in one |
| 2 | Medium | Spot a fork, pin, or skewer |
| 3 | Hard | Calculate a short forcing combination, usually mate in two |

The daily set is selected from built-in puzzle pools and refreshes at local midnight. Solving a level unlocks the next one. Rookie tracks solved puzzles, attempts, accuracy, rating, streak, and category performance.

### Review and analyze games

- **Replay and commentary:** step through a completed match, jump to a move, or play the sequence automatically. Move commentary highlights notable decisions and separates opening, middlegame, endgame, and match events.
- **Quick and real-time replay:** quick replay is available for recorded games; real-time replay is available when the game includes valid clock timings. Timed replay displays clocks and offers playback-speed controls.
- **Final analysis:** inspect an end-of-game summary with move-quality counts and notable positions. Analysis is an app-side search estimate, not a cloud engine or a tournament-grade evaluation.
- **Game history:** completed matches are archived on-device. Search by player or mode, filter by result, mode, or date, favorite games, inspect starting and final positions, review the move list, replay, export, or delete matches. The local archive retains up to 250 games.
- **Import a game:** paste PGN or choose a `.pgn` / `.txt` file, then review the imported move sequence with replay and analysis.
- **Export a game:** copy or export PGN in the available Classic or Rookie Modern format. Timed games can include clock information.
- **Position and move tools:** copy a position as FEN, inspect SAN move notation, and use undo and redo where the mode allows them.

### Customize the board and controls

The **Board Appearance** panel includes:

- Five board themes: **Classic Wood**, **Tournament Green**, **Ocean Blue**, **Minimal Dark**, and **Pixel Retro**.
- Four piece sets: **Staunton**, **Modern**, **Pixel**, and **Classic**.
- Controls for coordinates, legal-move dots, last-move highlights, sound effects, animation speed, and piece scale.
- Saved appearance presets that can be named, applied, renamed, and removed.

The options menu also includes dark, light, and system themes; compact, normal, and large UI sizing; piece-size adjustment; animation and capture effects; reduced motion; drawing mode; coaching detail; and sound mute and volume controls. Drawing mode adds colored square highlights and arrows to the board. Drawings can be cleared manually or configured to clear after a move.

### Personalization

- **English and Bahasa Indonesia:** switch the interface and learning content between the two built-in languages.
- **Local profile:** set a player name and view lesson progress, puzzle rating, daily streak, puzzle accuracy, and bot win/draw/loss totals.
- **Sound:** adjust volume or mute move, capture, check, checkmate, promotion, and interface cues.

## Getting started

### Run the web app

Serve `www/` from a local web server and open it in a browser:

```sh
python3 -m http.server 8000 --directory www
```

Then visit `http://localhost:8000`. The app uses `localStorage`, so saved data belongs to that browser and origin. It is not automatically shared between browsers or devices. The first page load must be able to retrieve the chess rules library from its CDN.

### Build the Android package

The GitHub Actions workflow at [`.github/workflows/build.yml`](.github/workflows/build.yml) creates a Capacitor Android project from `www/`, builds an APK, and publishes it as a workflow artifact. Run the workflow manually from the **Actions** tab or trigger it with a push.

The workflow requires a persistent signing key. Configure `ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD` as repository secrets, or provide the persistent debug keystore file described in the workflow. Download the APK from the completed workflow’s artifacts.

> **Signing matters for updates:** Android only installs an update over an existing app when both APKs use the same signing identity. Keep the keystore and its passwords backed up. Replacing an installation signed with another key may require uninstalling it first, which removes its app data.

## Repository layout

```text
.
├── www/
│   └── index.html              # Main browser app and Capacitor web payload
├── app/                        # Separate native Android / Jetpack Compose module
├── android/                    # Android launcher resources used by the packaging workflow
├── public/assets/aistudio/      # Additional exported app artifact
├── docs/
│   └── gameplay-preview.svg    # README gameplay illustration
├── gradle/                     # Gradle wrapper and version catalog
└── .github/workflows/
    └── build.yml               # Capacitor APK build and artifact upload
```

The repository also contains a native Android Compose module under `app/`. The current APK workflow packages the web app from `www/` with Capacitor; it does not build that Compose module.

## Local Android development

The native Compose module can be built independently with the included Gradle wrapper and a configured Android SDK:

```sh
./gradlew :app:assembleDebug
./gradlew :app:testDebugUnitTest
```

This module is a separate implementation and has its own screens, settings, and feature set. For the browser app and the APK produced by the GitHub Actions workflow, use `www/` and the Capacitor workflow described above.

## Data and privacy

- Rookie does not require an account or app-specific server for profiles, settings, lessons, puzzles, matches, or game history.
- Browser-app data is stored in the current browser’s `localStorage`; clearing site data or changing browser/device removes access to that local copy.
- The chess rules script is fetched from a public CDN when required. The source does not configure cloud sync or a Gemini API connection.
- Export important games as PGN before clearing browser data or moving to another device.

## Technical notes

- The main web experience is a single-page HTML/CSS/JavaScript app in `www/index.html`.
- Chess legality and notation are provided by `chess.js` 0.10.3, loaded from cdnjs.
- Bot search and move evaluation are implemented in the app and use a Web Worker where available; the interface has a time-sliced fallback.
- Profile settings and learning/puzzle statistics share the `rookie` storage record; the current match and archived games use `rookie_match_v1` and `rookie_history_v1`.
- The native module uses Kotlin, Jetpack Compose, Room, and DataStore. It is not the source bundled into the Capacitor APK workflow.
