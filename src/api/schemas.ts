import { z } from 'zod';

/**
 * Commands that are not handled by moOde's REST API are passed through to MPD,
 * which answers with a map of "index": "key: value" pairs, e.g.
 * {"0": "volume: 100", "1": "state: play", ...}. This schema validates that raw
 * shape and transforms it into a plain lowercase-keyed record.
 */
export const mpdMapSchema = z
  .record(z.string(), z.string())
  .transform((entries): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const value of Object.values(entries)) {
      const sep = value.indexOf(': ');
      if (sep > 0) {
        out[value.slice(0, sep).toLowerCase()] = value.slice(sep + 2);
      } else {
        out[value.toLowerCase()] = '';
      }
    }
    return out;
  });

function toNum(value: string | undefined): number | undefined {
  if (value === undefined || value === '') return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function toBool(value: string | undefined): boolean {
  return value === '1';
}

export type PlaybackState = 'play' | 'pause' | 'stop';

export interface MpdStatus {
  state: PlaybackState;
  volume?: number;
  repeat: boolean;
  random: boolean;
  single: boolean;
  consume: boolean;
  playlist: number;
  playlistLength: number;
  song?: number;
  songId?: number;
  elapsed?: number;
  duration?: number;
  bitrate?: number;
  audio?: string;
  nextSong?: number;
  nextSongId?: number;
}

export const statusSchema = mpdMapSchema.transform((m): MpdStatus => {
  const state = m['state'];
  return {
    state: state === 'play' || state === 'pause' || state === 'stop' ? state : 'stop',
    volume: toNum(m['volume']),
    repeat: toBool(m['repeat']),
    random: toBool(m['random']),
    single: toBool(m['single']),
    consume: toBool(m['consume']),
    playlist: toNum(m['playlist']) ?? 0,
    playlistLength: toNum(m['playlistlength']) ?? 0,
    song: toNum(m['song']),
    songId: toNum(m['songid']),
    elapsed: toNum(m['elapsed']),
    duration: toNum(m['duration']),
    bitrate: toNum(m['bitrate']),
    audio: m['audio'],
    nextSong: toNum(m['nextsong']),
    nextSongId: toNum(m['nextsongid']),
  };
});

export interface CurrentSong {
  file?: string;
  title?: string;
  artist?: string;
  album?: string;
  albumArtist?: string;
  track?: string;
  date?: string;
  genre?: string;
  duration?: number;
  time?: number;
  pos?: number;
  id?: number;
  format?: string;
}

export const currentSongSchema = mpdMapSchema.transform((m): CurrentSong => ({
  file: m['file'],
  title: m['title'],
  artist: m['artist'],
  album: m['album'],
  albumArtist: m['albumartist'],
  track: m['track'],
  date: m['date'],
  genre: m['genre'],
  duration: toNum(m['duration']),
  time: toNum(m['time']),
  pos: toNum(m['pos']),
  id: toNum(m['id']),
  format: m['format'],
}));

/** Response of the REST API's `get_volume` command (a real JSON object). */
export const volumeStateSchema = z.looseObject({
  volume: z.string().nullable().optional(),
  muted: z.enum(['yes', 'no']).optional(),
  source: z.string().optional(),
  scope: z.string().optional(),
  can_volume: z.boolean().optional(),
  can_mute: z.boolean().optional(),
  can_transport: z.boolean().optional(),
  alert: z.string().optional(),
});
export type VolumeState = z.infer<typeof volumeStateSchema>;

/** Response of `toggle_play_pause`. */
export const toggleResultSchema = z.looseObject({
  state: z.string().optional(),
  alert: z.string().optional(),
});
export type ToggleResult = z.infer<typeof toggleResultSchema>;
