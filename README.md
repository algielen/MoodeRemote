# MoodeRemote

Control your local [moOde audio player](https://moodeaudio.org) from a native Android app —
including from the **Android notification drawer / lock-screen media controls**.

MoodeRemote talks to moOde's REST API over your LAN (`http://moode.local` by default, no auth).
The app never plays audio itself: it renders moOde's state and forwards your commands.

## Features

- **Now Playing** — cover art, title/artist/album, progress bar with seek, transport controls
  (play / pause / previous / next / stop), volume slider with mute. State is polled live from
  moOde.
- **Media notification** — a persistent media-style notification (via
  `react-native-track-player`) shown in the notification drawer with cover, metadata and
  transport buttons. Also drives the lock screen, Bluetooth and headset buttons.
- **Browse** — the full moOde web UI embedded in a WebView, for browsing the library and
  picking what to play (albums, playlists, radio stations).
- **Settings** — on first start the app opens here so you can set the moOde address. A
  **Discover** button finds moOde on the LAN automatically via mDNS (Android NSD); otherwise
  enter its address manually (`.local` names are rejected with an explanation, since Android
  often cannot resolve mDNS — use the player's IP, e.g. `http://192.168.1.50`). Also includes a
  read-only connection test and the status polling interval.

## How it works

moOde exposes a CLI-safe REST endpoint: `GET /command/?cmd=<command>`. Read-only commands
(`status`, `currentsong`, `get_volume`) return MPD-style maps that this app parses and
validates with zod. Transport commands (`play`, `pause`, `next`, `previous`, `stop`,
`set_volume …`, `seekid …`, `play_item …`) are fire-and-forget mutations that invalidate the
polled queries.

For the notification, the app feeds react-native-track-player a 1-second silent loop
(`assets/silent.wav`) at volume 0, purely to keep an Android media session alive, and mirrors
moOde's play state and current track into it. Notification button presses arrive as media
session events, are forwarded to the app, and translated into moOde transport commands.

## Development

```bash
npm ci
npx expo start        # then press "a" for Android (device or emulator)
```

Checks to run before considering a change done:

```bash
npx tsc --noEmit      # typecheck (strict)
npx expo lint         # lint
npx jest              # unit tests (recorded read-only fixtures, no live moOde needed)
```

### Android emulator

The emulator reaches your host machine via `10.0.2.2`. If the debug build doesn't connect:

```bash
adb shell settings put global debug_http_host 10.0.2.2:8081
```

`moode.local` (mDNS) usually does not resolve inside the emulator — open the **Settings** tab
in the app and enter moOde's LAN IP instead (mDNS discovery also won't cross the emulator's
NAT).

### Local Android build

A local debug build needs JDK 21 and the Android SDK:

```bash
cd android
JAVA_HOME="<path-to-jdk-21>" ANDROID_HOME="<path-to-sdk>" \
  ./gradlew app:assembleDebug --no-build-cache
```

See `AGENTS.md` for Windows-specific native build notes (long paths, build cache).

## Release (Android APK)

Releases are built in the cloud by GitHub Actions (`.github/workflows/release.yml`) with EAS
Build and attached to a GitHub release as an APK:

1. One-time: `npx eas-cli login && npx eas-cli project:init`
   (writes `expo.extra.eas.projectId` into `app.json` — commit it).
2. Add an `EXPO_TOKEN` secret to the GitHub repository
   (create the token at https://expo.dev/settings/access-tokens).
3. `git push`, then `git tag v1.0.0 && git push origin v1.0.0`
   (or trigger the workflow manually from the Actions tab).

## Project layout

```
src/
  api/        moOde REST client (client.ts), zod schemas (schemas.ts), commands (moode.ts)
  hooks/      TanStack Query hooks (useMoode.ts), notification permission hook
  store/      zustand settings store, persisted via expo-sqlite/kv-store
  media/      media-notification bridge: TrackPlayerBridge / NoopBridge, registry,
              playbackService (headless event handler), MediaBridgeProvider
  components/ CoverArt, TransportControls, VolumeControl, Slider, ConnectionBanner
  app/        expo-router routes: (tabs)/index (Now Playing), browse (WebView), settings
plugins/      Expo config plugins: MusicService registration, cleartext HTTP for LAN
modules/      Local Expo native module: mdns-discovery (Android NSD browse for moOde)
patches/      patch-package patches (react-native-track-player RN 0.88 new-arch fixes,
              reanimated CMake long-path fix for Windows)
scripts/      build utilities
.github/workflows/release.yml   EAS release workflow (APK on version tags)
```

See `AGENTS.md` for the full architecture notes and native build gotchas.

## License

MIT
