This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

**Default branch:** `main`.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## MoodeRemote architecture

Stack: Expo SDK 58 / RN 0.88 (new architecture), React 19, expo-router (routes in `src/app/`),
TanStack Query v5, zustand v5, zod v4, react-native-track-player 4.1.2, react-native-webview.
TypeScript strict (`noUncheckedIndexedAccess` on).

### Layers and data flow

```
src/app (routes)  →  src/components  →  src/hooks (TanStack Query)  →  src/api  →  moOde
                        ↑                    ↓ zustand settings (expo-sqlite/kv-store)
              src/media (notification bridge, independent of polling)
```

- `src/api/client.ts` — `createMoodeClient(baseUrl)` wraps `GET <base>/command/?cmd=...`
  (moOde's CLI-safe REST API, no auth) with timeout, JSON parsing and `MoodeError`.
  `src/api/moode.ts` exposes read-only calls (`getStatus`, `getCurrentSong`, `getVolumeState`)
  and mutations (`transport`, `setVolume`, `seekTo`, `playItem`, …).
  MPD passthrough commands return numbered maps (`{"0":"state: play",...}`); `src/api/schemas.ts`
  parses them with zod (`.transform`) into typed objects.
- `src/hooks/useMoode.ts` — `useMoodeClient()` returns `null` until `baseUrl` is set; the
  read-only queries (keyed `['moode', baseUrl, 'status'|'currentsong'|'volume']`) are
  `enabled: client != null` and polled at `pollIntervalMs`. Mutations (`useTransport`,
  `useVolumeControl`, `useSeek`) call the API then
  `invalidateQueries({ queryKey: ['moode', baseUrl] })`.
- `src/store/settings.ts` — zustand + `persist` on `expo-sqlite/kv-store`: `baseUrl`
  (`null` until configured — a `FirstRunGuard` in `src/app/_layout.tsx` then redirects to
  `/settings` on first start) and `pollIntervalMs`. `src/api/client.ts` has
  `baseUrlError()`, which only checks that the URL parses; `.local` (mDNS) hostnames are
  allowed there and resolved to an IP by Settings before saving.
- `src/api/discovery.ts` + local native module `modules/mdns-discovery/` — mDNS discovery via
  Android NSD (`_http._tcp`/`_moode._tcp`, one listener per service type — NsdManager rejects
  a reused listener — name/host containing "moode"), with a fallback that sends a raw mDNS A
  query for `moode.local`. `resolveHost()` in the same module resolves any `.local` name with
  a raw mDNS A query (multicast socket + QU bit; the same mechanism browsers use, since
  Android's `InetAddress` cannot be relied on for `.local`); Settings rewrites a `.local` base
  URL to the resolved IP at save time (`resolveMoodeUrl()`). Note: autolinking needs the
  static `expo-module.config.json` (the `.js` variant is not read for discovery in SDK 58)
  and `expo.autolinking.searchPaths: ["modules"]` in `package.json`. Requires
  `CHANGE_WIFI_MULTICAST_STATE` (manifest, install-time) plus the `NEARBY_WIFI_DEVICES`
  runtime permission on Android 13+ — requested from a user gesture via
  `useNearbyDevicesPermission()` (requesting at mount races with the notification permission
  dialog and the callback can be lost, leaving the promise pending). Both must be in
  `app.json` AND the generated `android/app/src/main/AndroidManifest.xml` — the manifest is
  only synced by `expo prebuild`, so after editing `app.json` either re-run prebuild or patch
  the manifest by hand before building. Native logs use the tag `MoodeMdns` (the system's own
  NSD logs use `MdnsDiscovery`).
- Tests must stay read-only: `src/api/__tests__/client.test.ts` runs against recorded fixtures
  in `src/api/__fixtures__/`. Never point tests at a live moOde with side-effecting commands.

### Media notification (Android)

The app plays no audio; moOde does. To get the notification-drawer media card, lock screen and
headset buttons, `src/media/TrackPlayerBridge.ts` feeds react-native-track-player a 2h silent
MP3 (`assets/silent-2h.mp3`) at volume 0 and mirrors moOde into it: `updateTrack()` on song
change (keyed by `meta.id`; same-song metadata tweaks use `updateMetadataForTrack` so the knob
doesn't reset), `setPlaying()` on play-state change, and `setPosition()` from
`MediaBridgeProvider`. RNTP v4 has no API to set the reported position — the notification seek
knob reads the underlying player's position — so `setPosition()` drives it with
`TrackPlayer.seekTo()` and the silent asset is 2 h long so seeks never clamp to the asset
duration (with the old 1 s loop the knob swept/wrapped erratically). Position is computed by
`src/media/position.ts` (`elapsed` + interpolation from the status poll's `dataUpdatedAt` while
playing, clamped to duration). The provider checks the session position every 500 ms and only
see seeks when it has drifted > 1.5 s while playing (> 0.5 s paused) — seeking on every tick
makes ExoPlayer rebuffer and the notification play/pause button flashes. The seek bar's *total*
comes from the media session metadata duration, which kotlinaudio takes from the player (the 2 h
asset) unless overridden — the RNTP patch adds `setNowPlayingDuration()` (MusicModule/MusicService)
which sets the override item's duration and invalidates the session metadata; the bridge calls
it from `updateTrack()` when the song duration is known. `src/media/MediaBridgeProvider.tsx`
owns the bridge and maps
remote events to moOde commands via `src/media/registry.ts` + `src/media/playbackService.ts`
(registered in `index.ts` with `TrackPlayer.registerPlaybackService`). Remote events fire in the
headless JS context when the app is killed and in the main context otherwise; the registry is
module-level so both reach the mounted UI handler. `NoopBridge` is the non-Android fallback.

### Config plugins and native code

- `plugins/withTrackPlayerService.js` — registers RNTP's `MusicService` (foregroundServiceType
  `mediaPlayback`) in the Android manifest; RNTP v4 ships no Expo plugin.
- `plugins/withCleartextTraffic.js` — `usesCleartextTraffic=true` (moOde is plain HTTP on LAN).
- Android permissions live in `app.json` (`POST_NOTIFICATIONS`, `FOREGROUND_SERVICE`,
  `FOREGROUND_SERVICE_MEDIA_PLAYBACK`, `WAKE_LOCK`, `INTERNET`).
- `patches/` (applied by `patch-package` on `postinstall`):
  - `react-native-track-player+4.1.2.patch` — RN 0.88 new-arch fixes: `Unit`-returning `launch`
    wrapper for expression-bodied `@ReactMethod`s (Job return type breaks TurboModule parsing),
    emit via a pushed `ReactContext` instead of `getReactNativeHost()`, and a Kotlin
    `originalItem ?: Bundle()` fix.
  - `react-native-reanimated+4.8.0.patch` — copies `android/../Common` into the CMake binary
    dir on Windows so object paths stay under MAX_PATH.

### Native Android builds

- The Gradle wrapper is pinned to **9.9.3** by `plugins/withGradleWrapper.js`, which rewrites
  `android/gradle/wrapper/gradle-wrapper.properties` on every `expo prebuild` (the SDK 58 template ships 9.4.1).
  Gradle >= 9.8.0 is required to run on JDK 27, so this is the newest line that supports current JDKs.
- Kotlin is pinned to **2.4.20** (also written by that plugin as `android.kotlinVersion` in
  `android/gradle.properties`) plus patch-package patches (`@react-native+gradle-plugin`,
  `expo-modules-autolinking`, `expo-modules-core`): RN 0.88 / Expo 58 ship KGP 2.2.x in their Gradle plugins,
  which cannot compile against Gradle >= 9.7 (embedded Kotlin 2.4 metadata), and expo's pika-compiler tops
  out at `1.1.0-2.4.20`.
- If native outputs look stale, rebuild with `--no-build-cache` and delete `android/build`,
  `android/.gradle`, `node_modules/**/.cxx`.

```bash
cd android
JAVA_HOME="<jdk>" ANDROID_HOME="<sdk>" ./gradlew app:assembleDebug -x lint -x test \
  --no-build-cache -PreactNativeArchitectures=x86_64 --console=plain
```

The Gradle project is `android/` (generated by `expo prebuild`, gitignored) — in Android Studio,
open the `android/` folder, not the repo root (the root has no `settings.gradle`, which is what
the "does not contain a Gradle build" complaint means).

### Release

`.github/workflows/release.yml` builds the APK with EAS on `v*.*.*` tags (or manual dispatch)
and creates a GitHub release. Needs repo secret `EXPO_TOKEN` and a one-time
`npx eas-cli login && npx eas-cli project:init` (commits `expo.extra.eas.projectId`).
