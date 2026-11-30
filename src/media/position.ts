/**
 * Computes the current playback position (in seconds) from a polled moOde
 * status snapshot. While playing, the position is interpolated between polls
 * using the snapshot's `dataUpdatedAt` timestamp, so the media notification's
 * seek knob advances smoothly instead of stepping once per poll.
 *
 * Returns null when no position is known yet (e.g. nothing playing).
 */
export function computePositionSeconds(options: {
  elapsed?: number;
  duration?: number;
  dataUpdatedAt: number;
  now: number;
  playing: boolean;
}): number | null {
  const { elapsed, duration, dataUpdatedAt, now, playing } = options;
  if (elapsed == null) return null;
  let position = playing ? elapsed + Math.max(0, now - dataUpdatedAt) / 1000 : elapsed;
  if (duration != null && duration > 0) {
    // Stay a hair below the end so the knob never pins at 100% mid-track.
    position = Math.min(position, Math.max(0, duration - 0.05));
  }
  return Math.max(0, position);
}
