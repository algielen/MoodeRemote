export interface NowPlayingMeta {
  /** Stable identity of the current song (id or file), used to detect track changes. */
  id?: string;
  title: string;
  artist?: string;
  album?: string;
  artworkUrl?: string;
  /** Duration in seconds; undefined for live streams (radio). */
  duration?: number;
}

export type MediaCommand = 'play' | 'pause' | 'toggle' | 'next' | 'previous' | 'stop' | 'seek';

export type MediaCommandHandler = (command: MediaCommand, positionSeconds?: number) => void;

/**
 * Platform abstraction for the notification-drawer / lock-screen media controls.
 * Implemented with react-native-track-player on Android; a no-op elsewhere so
 * the rest of the app stays platform-agnostic.
 */
export interface MediaBridge {
  setup(): Promise<void>;
  setHandler(handler: MediaCommandHandler | null): void;
  updateTrack(meta: NowPlayingMeta): Promise<void>;
  setPlaying(playing: boolean): Promise<void>;
  /**
   * Stops playback and removes the media notification entirely. Pausing alone
   * leaves a non-dismissable notification on Android, so this must be called
   * when moOde reports `stop` (nothing loaded/playing).
   */
  stop(): Promise<void>;
  /**
   * Sets the position shown in the media notification's seek bar, in seconds.
   * The app never plays audio itself, so this is the only source of truth for
   * the knob — it must be fed from moOde's polled `elapsed`.
   */
  setPosition(positionSeconds: number): Promise<void>;
  /** Current position of the media session's player, in seconds (null if unknown). */
  getPosition(): Promise<number | null>;
}
