# Stale, non-dismissable media notification after moOde stops or idles in pause

- **Date:** 2026-12-10
- **Severity:** medium (battery drain + confusing UI; no data loss)
- **Status:** fixed in `8354da7` (release v1.0.1)
- **Component:** `src/media/` (react-native-track-player bridge)

## Symptoms

1. A media notification stayed visible and non-dismissable even when moOde
   reported `state: stop` (nothing playing) and the app was closed. The
   displayed track showed the placeholder's default runtime of 2 h (the length
   of the silent asset used to drive the notification).
2. A notification for a song paused for a very long time also persisted
   indefinitely, keeping the app's media-playback foreground service (and its
   wakelock) alive and wasting battery.

## Root cause

`MediaBridgeProvider` only ever called `bridge.setPlaying(false)` when moOde
was not playing, which maps to `TrackPlayer.pause()`. On Android, pausing a
media session does **not** remove the notification — it stays visible and
non-dismissable as long as a track remains in the player's queue. The queue
was never cleared, and `updateTrack()` kept being called with fallback
metadata (no duration), so the notification showed the silent asset's 2 h
duration and survived app restarts.

## Fix

- `MediaBridge` gained a `stop()` method (`TrackPlayer.stop()` + `reset()`),
  the only operation that actually removes the notification; the provider
  calls it when moOde reports `stop`.
- After 10 minutes of continuous `pause`, the bridge is stopped entirely
  (notification + foreground service released) and only re-attaches when the
  app returns to the foreground (`AppState` → `'active'`).

## Related notes

- The 500 ms position-sync loop is cheap (a JS timer + occasional native
  `seekTo`); it does not hold a wakelock. The battery cost came from the
  living media session itself, which the teardown now releases.
- Manual verification on device still recommended: play → stop in moOde →
  notification gone, including after force-closing the app.
