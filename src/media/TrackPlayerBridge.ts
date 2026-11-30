import TrackPlayer, {
  AppKilledPlaybackBehavior,
  Capability,
  RepeatMode,
  State,
  type AddTrack,
} from 'react-native-track-player';

import silentTrack from '../../assets/silent.wav';
import { setMediaCommandHandler } from './registry';
import type { MediaBridge, MediaCommandHandler, NowPlayingMeta } from './types';

const TRACK_ID = 'moode-now-playing';

/**
 * Android media bridge backed by react-native-track-player. The app never plays
 * audio itself (moOde does, on its own hardware), so the player is fed a 1s
 * silent loop at volume 0 purely to drive the media notification, lock screen
 * and headset/Bluetooth buttons, and to mirror moOde's play state.
 */
export class TrackPlayerBridge implements MediaBridge {
  private ready = false;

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
    await TrackPlayer.reset();
    const track = {
      id: TRACK_ID,
      // Metro asset reference (a number at runtime), resolved by the library.
      url: silentTrack as unknown as string,
      title: meta.title,
      artist: meta.artist ?? '',
      album: meta.album ?? '',
      artwork: meta.artworkUrl,
      duration: meta.duration !== undefined && meta.duration > 0 ? meta.duration : undefined,
      isLiveStream: meta.duration === undefined,
    } satisfies AddTrack;
    await TrackPlayer.add(track);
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
}
