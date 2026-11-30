import type { MediaCommandHandler } from './types';

/**
 * Module-level registry so the headless playback service (which runs without
 * React) can forward media-button events to the mounted UI handler.
 */
let handler: MediaCommandHandler | null = null;

export function setMediaCommandHandler(next: MediaCommandHandler | null): void {
  handler = next;
}

export function dispatchMediaCommand(command: Parameters<MediaCommandHandler>[0], positionSeconds?: number): void {
  handler?.(command, positionSeconds);
}
