# V Player

> **Open-source retro vinyl & pixel-CRT music player for Android, Windows PC, and Web.**

**V Player** (hardware UI: *SIDE B*) pairs a tactile spinning turntable with a crisp pixel-art CRT control deck. Play offline tracks directly from your device or mirror and control background playback from **Apple Music**, **Echo Music**, and **Windows PC media sessions**.

Licensed under the [Apache License 2.0](./LICENSE).

---

## Features

### Turntable & Ambient Visuals
- **Adaptive Landscape & Portrait Layouts:** Side-by-side 45% / 55% hardware bay in landscape, and a 49% / 51% stacked layout in portrait with a compact single-line track ticker and stacked full-width audio sliders.
- **Full-Disc Vinyl Player:** Picture-disc vinyl artwork with center label, animated tonearm (syncs to play/pause state), `STEREO` indicator, `16 / 24 / 33 / 45 / 78 RPM` rotation speeds, and **touch/pointer circular vinyl scrubbing** with on-stage seek readout.
- **In-App Screen Saver Mode:** Manual trigger button or configurable auto-idle timer (`OFF`, `30S`, `1M`, `3M`) with smooth slide-to-center & enlarge vinyl animation, optional **Screen Wake Lock** (`FLAG_KEEP_SCREEN_ON` on Android & Wake Lock API on Web), swipe-to-skip track support, and subtle mini transport controls.
- **Editable Turntable & Screen Saver Background:** Switch between the **8-Bit Retro** pixel scene, **Album Art**, **Dark Void**, or upload your own **Custom Photo** (stored offline in IndexedDB) with an adjustable **0–28px Blur** slider.
- **Hardware Themes & Visualisers:** Switch between **Red**, **Grey**, and **White** themes, toggle CRT scanlines/dimmer, and watch the 16-band pixel spectrum & 2-column turntable equalizer.

### Playback, Devices & Background Sync
- **Multi-Source Deck:** Switch cleanly between **Local**, **Apple Music**, and **Echo Music**.
- **Android Live Background Sync:** Mirrors active Android `MediaSession` metadata, album art, interpolated progress, and transport controls (`play`, `pause`, `next`, `previous`, `seek`) for Apple Music and Echo Music via notification listener access (`ExternalMediaPlugin`).
- **PC Background Media Sync (Windows):** Mirrors active Windows SMTC media sessions through the Node.js backend (`/api/v1/media`) and follows the selected player tab.
- **Real-Time Phone Volume & Output Routing:** Bidirectional sync with Android `STREAM_MUSIC` hardware volume buttons, true Web Audio `ChannelSplitterNode` **L/R Stereo Balance** + `GainNode` master volume for Local & imported Echo tracks, and a **Play On** audio output device switcher when multiple outputs (Phone Speaker, Bluetooth, Wired Headset, USB Audio) are connected.
- **Offline Library & Playlists:** Import local audio files into IndexedDB (`All Songs`, `Recent`, `Favorites`, `Albums`, `Artists`, `Playlists`), reorder the Queue, search tracks, or control playback via lock-screen / Bluetooth / keyboard shortcuts.

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend & Mobile** | React 18, TypeScript, Vite 5, Capacitor 6 (Android), Web Audio API, IndexedDB |
| **Android Native Bridge** | Java (`ExternalMediaPlugin`, `FullscreenPlugin`, `SideBNotificationListener`) |
| **Backend (Optional / PC SMTC)** | Node.js, TypeScript, Express 5, Prisma, PostgreSQL, Zod, Helmet, Swagger UI |

---

## Repository Structure

```text
.
├── frontend/                   # React + TypeScript + Vite + Capacitor Android app
│   ├── src/
│   │   ├── components/         # VinylPlayer, SourceSelector, MusicInfo, MusicControls, Library, Queue, Search, Settings
│   │   ├── contexts/           # PlayerContext, LibraryContext
│   │   ├── hooks/              # usePlayback, useMusicLibrary, useKeyboardShortcuts
│   │   ├── mobile/             # Capacitor bridges (externalMedia, fullscreen, mediaControls, audioSession)
│   │   ├── providers/          # LocalProvider, AppleMusicProvider, EchoMusicProvider
│   │   ├── services/           # audio (Web Audio engine), storage (IndexedDB), api, metadata
│   │   ├── styles/             # themes.css, global.css
│   │   └── types/
│   ├── android/                # Native Capacitor Android project & Gradle wrapper
│   ├── capacitor.config.ts
│   └── package.json
├── backend/                    # Optional Express 5 + Prisma API & Windows SMTC bridge
│   ├── prisma/
│   ├── src/
│   └── package.json
├── LICENSE                     # Apache License 2.0
└── README.md
```

---

## Getting Started

### 1. Frontend / Web (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Build the production bundle:

```bash
cd frontend
npm run build
```

Vite proxies `/api` requests to `http://localhost:3000` during local development (`vite.config.ts`).

### 2. Android APK (`frontend/android/`)

Build the web bundle, sync Capacitor assets, and assemble the debug APK:

```bash
cd frontend
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

Install over USB ADB:

```bash
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

### 3. Backend (`backend/`, optional for Windows SMTC & API features)

```bash
cd backend
npm install
npm run db:generate
npm run dev
```

Available backend scripts:
- `npm run dev` — Start development server with watch mode (`tsx watch src/server.ts`)
- `npm run build` — Compile TypeScript
- `npm run start` — Run compiled server (`dist/server.js`)
- `npm run test` — Run backend tests (`tsx --test src/app.test.ts`)
- `npm run db:validate` — Validate Prisma schema

---

## Open Source & Contributing

**V Player** is an open-source project released under the **Apache License 2.0** (see [LICENSE](./LICENSE)).

Contributions, bug reports, and pull requests are welcome:
1. Fork the repository and create a feature or fix branch.
2. Keep frontend (`frontend/`) and backend (`backend/`) concerns cleanly separated (`AGENTS.md`).
3. Verify `npm run build` in `frontend/` and `npm run test` in `backend/` before opening a pull request.
