# SIDE B

**Your music, your universe.**

SIDE B is a landscape-only universal music player combining the tactile nostalgia of a vintage vinyl turntable with a retro analog × pixel art × CRT interface for **Android**, **iOS**, and **Web**.

---

## Key Features

### Turntable & Visual Experience
- **Landscape-First Hardware Layout:** 45% left vinyl turntable bay / 55% right control deck.
- **Interactive Vinyl Player:** Rotating pixelated vinyl record with live **album cover center label**, animated tonearm (tracks play/pause state), `STEREO` indicator, `33 / 45 RPM` speed selector, and an **8-bit Mario-themed** pixel backdrop.
- **Colour Theme Switcher:** Instant switching between **Red** (default), **Grey**, and **White** themes.
- **Pixelated Music Visualiser:** 16-band CRT pixel spectrum display synced to live audio playback, alongside a 2-column turntable equalizer.

### Playback, Audio & Library
- **Unified Playback Engine:** Central `PlayerContext` managing **Local**, **Spotify**, and **Apple Music** provider adapters.
- **Offline Local Playback:** Import local audio files directly in the browser/device with IndexedDB metadata & blob storage (local audio files are never uploaded to the backend).
- **Audio Controls:** Seekable progress bar, Play/Pause, Next/Previous, Shuffle, Repeat / Repeat One, **Master Volume** with `%` readout + **Reset**, and **Left / Right (`L/R`) Stereo Balance** (`StereoPannerNode`) with **Reset**.
- **Library, Playlists, Queue & Search:** All Songs, Recent, Favorites, Albums, Artists, full Playlist Manager (create, rename, delete, add/remove/reorder, play/shuffle), Queue reordering, and provider-scoped Search.
- **Mobile & Media Integration:** Capacitor configuration for landscape-only orientation, `MediaSession` lock-screen/Bluetooth/headphone controls, and background audio session hooks.

---

## Repository Structure

```text
.
├── frontend/          # React + TypeScript + Vite + Capacitor mobile/web UI
│   ├── src/
│   │   ├── components/
│   │   │   ├── VinylPlayer/
│   │   │   ├── SourceSelector/
│   │   │   ├── MusicInfo/
│   │   │   ├── MusicControls/
│   │   │   ├── Library/
│   │   │   ├── Queue/
│   │   │   ├── Search/
│   │   │   └── Settings/
│   │   ├── contexts/
│   │   ├── hooks/
│   │   ├── providers/
│   │   ├── services/
│   │   ├── mobile/
│   │   ├── styles/
│   │   └── types/
│   ├── capacitor.config.ts
│   └── package.json
└── backend/           # Node.js + Express + Prisma + PostgreSQL API server
    ├── prisma/
    ├── src/
    └── package.json
```

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend & Mobile** | React 18, TypeScript, Vite, Capacitor 6, CSS / CSS Variables, IndexedDB, Web Audio API |
| **Backend** | Node.js, TypeScript, Express 5, Prisma, PostgreSQL, Zod, Helmet, Swagger UI |

---

## Getting Started

### 1. Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Build for production:

```bash
cd frontend
npm run build
```

Vite proxies `/api` requests to `http://localhost:3000` during local development (`vite.config.ts`).

### 2. Backend (`backend/`)

```bash
cd backend
npm install
npm run db:generate
npm run dev
```

Available backend scripts:
- `npm run dev` — Start development server with watch mode
- `npm run build` — Compile TypeScript
- `npm run start` — Run compiled server (`dist/server.js`)
- `npm run test` — Run backend tests
- `npm run db:validate` — Validate Prisma schema

---

## Development Guidelines

- **Offline-First Local Audio:** Local audio files remain strictly on the user's device.
- **Official Provider Flows:** Spotify and Apple Music integrations use official OAuth / MusicKit flows without proxying copyrighted streams or exposing private keys.
- **Role Separation:** Frontend (`frontend/`) and Backend (`backend/`) are maintained as separate workspaces communicating over `/api/v1`.

