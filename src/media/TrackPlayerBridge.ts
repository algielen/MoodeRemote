import { NativeModules } from 'react-native';

import TrackPlayer, {
  AppKilledPlaybackBehavior,
  Capability,
  RepeatMode,
  State,
  type AddTrack,
} from 'react-native-track-player';

import silentTrack from '../../assets/silent-2h.mp3';
import { setMediaCommandHandler } from './registry';
import type { MediaBridge, MediaCommandHandler, NowPlayingMeta } from './types';

const TRACK_ID = 'moode-now-playing';

// Patched into RNTP's native module (see patches/react-native-track-player):
// reports the song duration to the media session so the notification seek
// bar's total is the song length, not the silent asset's length.
const TrackPlayerModule = NativeModules.TrackPlayerModule as
  | { setNowPlayingDuration?: (seconds: number) => Promise<unknown> }
  | undefined;

/**
 * Android media bridge backed by react-native-track-player. The app never plays
 * audio itself (moOde does, on its own hardware), so the player is fed a 2-hour
 * silent MP3 at volume 0 purely to drive the media notification, lock screen
 * and headset/Bluetooth buttons, and to mirror moOde's play state.
 *
 * RNTP v4 has no API to set the reported position directly — the notification's
 * seek knob reads the underlying player's position. So the silent asset is long
 * (2 h, far beyond any song) and `setPosition()` drives the knob with
 * `TrackPlayer.seekTo()`: while playing, Android interpolates the knob forward
 * at 1x between our updates, which matches moOde's real playback.
 */
export class TrackPlayerBridge implements MediaBridge {
  private ready = false;
  private trackKey: string | null = null;
  private lastPosition = 0;

  async setup(): Promise<void> {
    if (this.ready) return;
    await TrackPlayer.setupPlayer();
    await TrackPlayer.updateOptions({
      android: {
        appKilledPlaybackBehavior: AppKilledPlaybackBehavior.StopPlaybackAndRemoveNotification,
        alwaysPauseOnInterruption: true,
      },
      capabilities: [
        Capability.Play,
        Capability.Pause,
        Capability.Stop,
        Capability.SkipToNext,
        Capability.SkipToPrevious,
        Capability.SeekTo,
      ],
      compactCapabilities: [
        Capability.Play,
        Capability.Pause,
        Capability.SkipToNext,
        Capability.SkipToPrevious,
      ],
      progressUpdateEventInterval: 1,
    });
    await TrackPlayer.setVolume(0);
    await TrackPlayer.setRepeatMode(RepeatMode.Track);
    this.ready = true;
  }

  setHandler(handler: MediaCommandHandler | null): void {
    setMediaCommandHandler(handler);
  }

  async updateTrack(meta: NowPlayingMeta): Promise<void> {
    if (!this.ready) return;
    const key = meta.id ?? `${meta.title}|${meta.artist ?? ''}`;
    const duration = meta.duration !== undefined && meta.duration > 0 ? meta.duration : undefined;
    if (key !== this.trackKey) {
      // New song: rebuild the queue. reset() zeroes the player position, so
      // re-apply the last known position right after adding.
      this.trackKey = key;
      await TrackPlayer.reset();
      const track = {
        id: TRACK_ID,
        // Metro asset reference (a number at runtime), resolved by the library.
        url: silentTrack as unknown as string,
        title: meta.title,
        artist: meta.artist ?? '',
        album: meta.album ?? '',
        artwork: meta.artworkUrl,
        duration,
        isLiveStream: duration === undefined,
      } satisfies AddTrack;
      await TrackPlayer.add(track);
      await TrackPlayer.seekTo(this.lastPosition);
      if (duration !== undefined) await this.setSessionDuration(duration);
    } else {
      // Same song, only metadata changed (e.g. artwork finished loading):
      // patch the existing track instead of resetting, which would jump the
      // notification knob back to 0.
      await TrackPlayer.updateMetadataForTrack(0, {
        title: meta.title,
        artist: meta.artist ?? '',
        album: meta.album ?? '',
        artwork: meta.artworkUrl,
        duration,
      });
      if (duration !== undefined) await this.setSessionDuration(duration);
    }
  }

  private async setSessionDuration(durationSeconds: number): Promise<void> {
    try {
      await TrackPlayerModule?.setNowPlayingDuration?.(durationSeconds);
    } catch {
      // Native build without the patched method: the seek bar total falls
      // back to the placeholder asset length; position still syncs.
    }
  }

  async setPlaying(playing: boolean): Promise<void> {
    if (!this.ready) return;
    const playback = await TrackPlayer.getPlaybackState();
    if (playing && playback.state !== State.Playing && playback.state !== State.Buffering) {
      await TrackPlayer.play();
    } else if (!playing && playback.state === State.Playing) {
      await TrackPlayer.pause();
    }
  }

  async stop(): Promise<void> {
    if (!this.ready) return;
    this.trackKey = null;
    this.lastPosition = 0;
    try {
      // stop() removes the notification; reset() also clears the queue so a
      // later updateTrack() rebuilds from scratch instead of resuming the
      // stale track.
      await TrackPlayer.stop();
      await TrackPlayer.reset();
    } catch {
      // Player already stopped: nothing to remove.
    }
  }

  async setPosition(positionSeconds: number): Promise<void> {
    if (!this.ready) return;
    const position = Math.max(0, positionSeconds);
    this.lastPosition = position;
    await TrackPlayer.seekTo(position);
  }

  async getPosition(): Promise<number | null> {
    if (!this.ready) return null;
    try {
      const progress = await TrackPlayer.getProgress();
      return progress.position;
    } catch {
      return null;
    }
  }
}
