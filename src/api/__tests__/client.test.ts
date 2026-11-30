import { describe, expect, it, jest } from '@jest/globals';

import { baseUrlError, createMoodeClient, MoodeError, normalizeBaseUrl, type FetchLike } from '../client';
import { currentSongSchema, statusSchema, volumeStateSchema } from '../schemas';

import currentSongFixture from '../__fixtures__/currentsong.json';
import statusFixture from '../__fixtures__/status.json';
import volumeFixture from '../__fixtures__/get_volume.json';

describe('normalizeBaseUrl', () => {
  it('adds http:// when the scheme is missing', () => {
    expect(normalizeBaseUrl('moode.local')).toBe('http://moode.local');
    expect(normalizeBaseUrl('192.168.1.50:8080')).toBe('http://192.168.1.50:8080');
  });

  it('keeps an explicit scheme and strips trailing slashes', () => {
    expect(normalizeBaseUrl('http://moode.local/')).toBe('http://moode.local');
    expect(normalizeBaseUrl('https://moode.local///')).toBe('https://moode.local');
  });

  it('returns an empty string for empty input (no fixed default)', () => {
    expect(normalizeBaseUrl('   ')).toBe('');
  });
});

describe('baseUrlError', () => {
  it('accepts IP addresses and hostnames', () => {
    expect(baseUrlError('http://192.168.1.215')).toBeNull();
    expect(baseUrlError('192.168.1.215:8080')).toBeNull();
    expect(baseUrlError('http://moode.example.com')).toBeNull();
  });

  it('accepts .local (mDNS) names — Settings resolves them to an IP before saving', () => {
    expect(baseUrlError('http://moode.local')).toBeNull();
    expect(baseUrlError('moode.local')).toBeNull();
  });

  it('rejects empty and invalid input', () => {
    expect(baseUrlError('')).not.toBeNull();
    expect(baseUrlError('http://')).not.toBeNull();
  });
});

describe('schemas against recorded moOde responses', () => {
  it('parses the MPD status map', () => {
    const status = statusSchema.parse(statusFixture);
    expect(status.state).toBe('play');
    expect(status.volume).toBe(100);
    expect(status.repeat).toBe(true);
    expect(status.random).toBe(false);
    expect(status.playlistLength).toBe(14);
    expect(status.song).toBe(3);
    expect(status.songId).toBe(109);
    expect(status.elapsed).toBeCloseTo(73.955);
    expect(status.duration).toBeCloseTo(442.106);
    expect(status.audio).toBe('44100:16:2');
    expect(status.nextSongId).toBe(110);
  });

  it('parses the MPD currentsong map', () => {
    const song = currentSongSchema.parse(currentSongFixture);
    expect(song.title).toBe('Melancholy Man');
    expect(song.artist).toBe('The Wake');
    expect(song.album).toBe('Here Comes Everybody + Singles');
    expect(song.file).toContain('04. Melancholy Man.flac');
    expect(song.id).toBe(109);
    expect(song.pos).toBe(3);
    expect(song.duration).toBeCloseTo(442.106);
    expect(song.date).toBe('1985');
  });

  it('parses the get_volume object', () => {
    const volume = volumeStateSchema.parse(volumeFixture);
    expect(volume.volume).toBe('0');
    expect(volume.muted).toBe('no');
  });
});

function fakeFetch(payload: unknown, init?: { ok?: boolean; status?: number }) {
  const ok = init?.ok ?? true;
  const status = init?.status ?? 200;
  return jest.fn<FetchLike>(async () => {
    return {
      ok,
      status,
      text: async () => (typeof payload === 'string' ? payload : JSON.stringify(payload)),
    } as Response;
  });
}

describe('createMoodeClient', () => {
  it('issues a GET with the encoded cmd and parses the response via the schema', async () => {
    const fetchFn = fakeFetch(statusFixture);
    const client = createMoodeClient('http://moode.local/', { fetchFn });
    const status = await client.cmd('status', statusSchema);
    expect(status.state).toBe('play');
    expect(fetchFn.mock.calls[0]?.[0]).toBe('http://moode.local/command/?cmd=status');
  });

  it('URL-encodes commands that carry arguments', async () => {
    const fetchFn = fakeFetch({ '0': 'OK' });
    const client = createMoodeClient('moode.local', { fetchFn });
    await client.rawCmd('play_item NAS/My Album/01 Song.flac');
    expect(fetchFn.mock.calls[0]?.[0]).toBe(
      `http://moode.local/command/?cmd=${encodeURIComponent('play_item NAS/My Album/01 Song.flac')}`,
    );
  });

  it('throws MoodeError with the HTTP status on error responses', async () => {
    const fetchFn = fakeFetch('nope', { ok: false, status: 500 });
    const client = createMoodeClient('http://moode.local', { fetchFn });
    await expect(client.rawCmd('status')).rejects.toBeInstanceOf(MoodeError);
    await expect(client.rawCmd('status')).rejects.toMatchObject({ status: 500 });
  });

  it('throws MoodeError on non-JSON responses', async () => {
    const fetchFn = fakeFetch('Unknown command');
    const client = createMoodeClient('http://moode.local', { fetchFn });
    await expect(client.rawCmd('bogus')).rejects.toBeInstanceOf(MoodeError);
  });

  it('throws MoodeError when the response does not match the schema', async () => {
    const fetchFn = fakeFetch({ unexpected: true });
    const client = createMoodeClient('http://moode.local', { fetchFn });
    await expect(client.cmd('status', statusSchema)).rejects.toBeInstanceOf(MoodeError);
  });

  it('throws MoodeError when fetch rejects (offline / unreachable)', async () => {
    const fetchFn = jest.fn<FetchLike>(async () => {
      throw new Error('Network request failed');
    });
    const client = createMoodeClient('http://moode.local', { fetchFn });
    await expect(client.rawCmd('status')).rejects.toBeInstanceOf(MoodeError);
  });
});
