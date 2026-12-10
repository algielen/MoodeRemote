import { setMediaCommandHandler } from './registry';
import type { MediaBridge, MediaCommandHandler } from './types';

/** Used on platforms without a media session (iOS/Windows/Linux) for now. */
export class NoopBridge implements MediaBridge {
  async setup(): Promise<void> {
    // No media notification on this platform yet.
  }

  setHandler(handler: MediaCommandHandler | null): void {
    setMediaCommandHandler(handler);
  }

  async updateTrack(): Promise<void> {
    // No-op.
  }

  async setPlaying(): Promise<void> {
    // No-op.
  }

  async stop(): Promise<void> {
    // No-op.
  }

  async setPosition(): Promise<void> {
    // No-op.
  }

  async getPosition(): Promise<number | null> {
    return null;
  }
}
