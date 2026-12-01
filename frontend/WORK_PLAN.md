# SIDE B — Frontend & Work Division Plan

**Product:** SIDE B — *Your music, your universe.*  
**Platform:** Android & iOS (Capacitor, Landscape-only)  
**Frontend Workspace:** `frontend/`  
**Backend Workspace:** `backend/` *(owned separately by the Backend Developer — do not modify from Frontend)*

---

## 1. Work Division (Frontend vs. Backend)

### Frontend Developer Scope (`frontend/`)
- React + TypeScript + Vite UI and Capacitor mobile integration (Android & iOS).
- Landscape-only layout (`~45%` Left Turntable / `~55%` Right Control Panel) with Retro Analog × Pixel Art × CRT design (dark charcoal, muted beige typography, vintage red accents).
- Visual components: rotating pixelated vinyl, tonearm animation, STEREO/power indicators, equalizer, source selector, album/track info, playback/volume controls, Library, Playlist Manager, Queue, Search, and Settings.
- Unified frontend playback engine (`PlayerContext`) and provider adapters (`LocalProvider`, `SpotifyProvider`, `AppleMusicProvider`).
- Offline-first local music playback, file import, IndexedDB/SQLite metadata persistence (never uploading local audio files to backend).
- Native mobile functionality via Capacitor: landscape lock (`landscape-left` / `landscape-right`), background audio playback, lock-screen / Control Center / notification controls, Bluetooth & headphone controls, and audio interruption handling.
- Android external Now Playing (user-granted notification access): mirror another app's active media-session metadata, artwork, and supported transport controls; system-wide detection is not available on iOS or web.
- Consumption of `/api/v1` REST contracts for auth, provider connections, metadata/playlist/favorites/queue/history/preferences sync, and search coordination.

### Backend Developer Scope (`backend/` — Separate Owner)
- Node.js + TypeScript + Express + PostgreSQL + Prisma + Zod + Swagger.
- Guest vs. Registered auth (`/api/v1/auth/*`), sessions, password reset, account deletion.
- Provider OAuth & token handling (`/api/v1/providers/*`): Spotify OAuth + encrypted tokens, Apple Music developer-token generation (private signing key kept strictly server-side).
- Metadata persistence & cross-device sync (`/api/v1/library/*`, `/playlists/*`, `/queue/*`, `/playback/*`, `/preferences`, `/search`).
- Database schema (`users`, `provider_connections`, `playlists`, `playlist_tracks`, `tracks`, `favorites`, `playback_history`, `user_preferences`, `user_queue`).

---

## 2. Frontend Folder Ownership (`frontend/src/`)

| Folder | Planned Responsibility (No Code Yet) |
|---|---|
| `src/components/VinylPlayer/` | Left 45% turntable: circular black pixelated vinyl, center label/artwork, spindle, continuous rotation & pause/resume sync, tonearm play/rest animation, STEREO & power indicators, pixel equalizer, screws/borders. |
| `src/components/SourceSelector/` | Top right provider switcher (`LOCAL`, `SPOTIFY`, `APPLE MUSIC`) with clear active indicator and provider status feedback. |
| `src/components/MusicInfo/` | Current album artwork, track title, artist name, album name. |
| `src/components/MusicControls/` | Progress bar (elapsed/total/seek), Play/Pause, Next, Previous, Shuffle, Repeat / Repeat One, volume slider, mute/unmute, quick panel triggers (Queue, Favorites, Library, Search, Settings). |
| `src/components/Library/` | Music library (All Songs, Recently Played, Favorites, Albums, Artists, Playlists) with search/sort/filter + Playlist Manager (create, rename, delete, add/remove/reorder tracks, play/shuffle). |
| `src/components/Queue/` | Active track, upcoming tracks, drag/touch reordering, remove from queue, play next. |
| `src/components/Search/` | Provider-scoped search across songs, artists, albums, and playlists. |
| `src/components/Settings/` | Connected accounts, default source, theme preferences, animation / reduced-motion settings, volume preferences, local library management, shortcut info, account management. |
| `src/contexts/` | `PlayerContext.tsx` (central playback state: active provider, playback state, current track, queue, volume, shuffle, repeat, position) and `LibraryContext.tsx`. |
| `src/hooks/` | `usePlayback.ts`, `useMusicLibrary.ts`, `useKeyboardShortcuts.ts` (plus touch/swipe interaction handlers). |
| `src/providers/` | Standardized adapters: `LocalProvider.ts`, `SpotifyProvider.ts`, `AppleMusicProvider.ts`. |
| `src/services/` | `api.ts` (`/api/v1` client), `storage.ts` (IndexedDB / SQLite local metadata), `audio.ts` (audio engine decoupled from UI rendering). |
| `src/mobile/` | `orientation.ts` (Capacitor landscape lock), `audioSession.ts` (Android foreground service / iOS `AVAudioSession`), `mediaControls.ts` (lock-screen, headphone, Bluetooth, interruptions). |
| `src/styles/` | `variables.css` (dark charcoal, muted beige, vintage red tokens), `global.css` (landscape layout, safe areas), `animations.css` (vinyl/tonearm/CRT animations respecting reduced-motion). |
| `src/types/` | `music.ts` and `player.ts` (shared frontend track, playlist, provider, queue, and playback state contracts). |

---

## 3. Phased Work Plan

### Phase 1 — Visual Foundation & Mobile Shell
1. **Project & Capacitor Bootstrap (`frontend/`):** Initialize React + TypeScript + Vite and Capacitor Android/iOS targets.
2. **Native Landscape Enforcement:** Configure native Android & iOS orientation (`landscape-left`, `landscape-right`, no portrait layout) and safe-area handling.
3. **Design Tokens & Layout Skeleton:** Set up `styles/variables.css`, `global.css`, `animations.css` with the 45% / 55% landscape split.
4. **Turntable & Control Panel UI:** Build `VinylPlayer`, `SourceSelector`, `MusicInfo`, and `MusicControls` with real functional state bindings (no decorative-only buttons) and meaningful UI feedback.
5. **Secondary Panel Navigation:** Wire panel switching for `Library`, `Queue`, `Search`, and `Settings` without breaking playback.

### Phase 2 — Unified Audio Engine & Offline Local Player
1. **Types & Central Context:** Define `types/music.ts`, `types/player.ts`, `PlayerContext`, and `LibraryContext`.
2. **Local Storage & File Import:** Build `services/storage.ts` (IndexedDB / SQLite) and multi-file audio selection + metadata/artwork extraction without uploading audio files.
3. **Decoupled Audio & Local Adapter:** Build `services/audio.ts` and `providers/LocalProvider.ts` so vinyl animation never causes audio stuttering.
4. **Library, Playlists, Queue & Search:** Complete all local library views, playlist CRUD + track reordering, touch-reorderable queue, favorites, and local search.
5. **Native Background & Lock-Screen Controls:** Implement `mobile/audioSession.ts` and `mobile/mediaControls.ts` (Android foreground media service + iOS `AVAudioSession`, Now Playing metadata, lock-screen & Bluetooth/headphone commands, audio interruption recovery, and state sync on foreground return).
6. **Backend Sync Integration (Optional/Online):** Connect `services/api.ts` to Backend `/api/v1` endpoints for registered users' playlists, favorites, history, queue, and preferences, while keeping Guest/Offline mode 100% functional.

### Phase 3 — Spotify Integration
1. **OAuth Connection Flow:** Integrate Spotify connection UI in `Settings` / `SourceSelector` against Backend `/api/v1/providers/spotify/*` (PKCE / OAuth state validation handled securely).
2. **Spotify Adapter:** Implement `providers/SpotifyProvider.ts` using official Spotify playback SDK / Connect mechanisms (respecting Premium & platform policies; no stream proxying).
3. **State & Error Handling:** Synchronize application state, Spotify playback state, and native media session; display clear feedback for expired auth, unavailable devices, or disconnected accounts.

### Phase 4 — Apple Music Integration
1. **MusicKit Authorization:** Fetch short-lived developer token from Backend (`backend/` keeps private signing key) and authorize user via MusicKit JS / native MusicKit.
2. **Apple Music Adapter:** Implement `providers/AppleMusicProvider.ts` for catalog search, user library, playlists, albums, artists, metadata, and official MusicKit playback.
3. **State Synchronization:** Keep `PlayerContext`, MusicKit playback state, and OS lock-screen/media controls synchronized.

### Phase 5 — Testing, Performance & Mobile Hardening
1. **Cross-Device Landscape QA:** Verify aspect ratios, notches/safe areas, and touch targets on Android & iOS.
2. **Background & Interruption QA:** Test screen lock, app switching, incoming calls, headphone unplug, and Bluetooth device switching; verify vinyl/tonearm state resyncs cleanly on resume.
3. **Performance & Motion:** Verify fast launch, minimal re-renders during playback progress ticks, efficient artwork caching, and reduced-motion compliance.
4. **Error & Offline Resilience:** Verify graceful fallback when backend or network is unavailable.

---

## 4. Non-Negotiable Acceptance Checklist
- [ ] Launches directly in landscape (`landscape-left` / `landscape-right`); no portrait UI.
- [ ] Left vinyl turntable (`~45%`) & right control panel (`~55%`) match retro analog × pixel art × CRT identity.
- [ ] Vinyl rotation & tonearm position stay synchronized with play/pause/foreground resume.
- [ ] Single unified `PlayerContext` drives `LocalProvider`, `SpotifyProvider`, and `AppleMusicProvider`.
- [ ] Local music works completely offline; local audio files are never uploaded to the backend.
- [ ] Native background playback, lock-screen controls, and Bluetooth/headphone controls work on Android & iOS.
- [ ] No backend files modified by Frontend; all backend contracts consumed via `/api/v1`.

