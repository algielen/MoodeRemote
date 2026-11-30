export interface NowPlayingMeta {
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
}
