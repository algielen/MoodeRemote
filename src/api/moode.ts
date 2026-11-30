import type { MoodeClient } from './client';
import {
  currentSongSchema,
  statusSchema,
  toggleResultSchema,
  volumeStateSchema,
  type CurrentSong,
  type MpdStatus,
  type ToggleResult,
  type VolumeState,
} from './schemas';

/** Read-only: MPD `status` (state, elapsed, duration, volume, queue position...). */
export function getStatus(client: MoodeClient): Promise<MpdStatus> {
  return client.cmd('status', statusSchema);
}

/** Read-only: MPD `currentsong` (title, artist, album, file, pos, id...). */
export function getCurrentSong(client: MoodeClient): Promise<CurrentSong> {
  return client.cmd('currentsong', currentSongSchema);
}

/** Read-only: REST API `get_volume` (volume, muted, capabilities). */
export function getVolumeState(client: MoodeClient): Promise<VolumeState> {
  return client.cmd('get_volume', volumeStateSchema);
}

export type TransportAction = 'toggle' | 'next' | 'previous' | 'play' | 'pause' | 'stop';

export function transport(client: MoodeClient, action: TransportAction): Promise<unknown> {
  switch (action) {
    case 'toggle':
      return client.cmd('toggle_play_pause', toggleResultSchema) as Promise<unknown>;
    default:
      // `play`, `pause`, `stop` are always relayed to MPD; `next`/`previous` follow
      // the active source (MPD or renderer). Both answer {"0":"OK"} or similar.
      return client.rawCmd(action);
  }
}

export function setVolume(client: MoodeClient, volume: number): Promise<unknown> {
  const v = Math.min(100, Math.max(0, Math.round(volume)));
  return client.rawCmd(`set_volume ${v}`);
}

export function stepVolume(client: MoodeClient, delta: number): Promise<unknown> {
  const n = Math.abs(Math.round(delta));
  return client.rawCmd(delta >= 0 ? `set_volume -up ${n}` : `set_volume -dn ${n}`);
}

export function toggleMute(client: MoodeClient): Promise<unknown> {
  return client.rawCmd('set_volume -mute');
}

export function seekTo(client: MoodeClient, songId: number, seconds: number): Promise<unknown> {
  return client.rawCmd(`seekid ${songId} ${Math.max(0, Math.floor(seconds))}`);
}

/** Plays a queue item, folder, album, playlist or radio station by path/URL. */
export function playItem(client: MoodeClient, path: string): Promise<unknown> {
  return client.rawCmd(`play_item ${path}`);
}

/** Cover art URL for a song file, as served by moOde's coverart.php. */
export function coverArtUrl(client: MoodeClient, file: string, cacheKey?: string | number): string {
  const base = `${client.baseUrl}/coverart.php/${encodeURIComponent(file)}`;
  // Fragment is never sent to the server but busts the image cache per song.
  return cacheKey !== undefined ? `${base}#${cacheKey}` : base;
}

export type { CurrentSong, MpdStatus, ToggleResult, VolumeState };
