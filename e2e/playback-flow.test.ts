/**
 * E2E playback flow against a live moOde, using the app's own API layer
 * (src/api/moode.ts) and zod schemas — the same code paths the UI calls.
 *
 * RUNS SIDE-EFFECTING COMMANDS. Only ever target the disposable moode-docker
 * container (MOODE_BASE_URL=http://localhost:8080), never a real moOde Pi.
 *
 *   npx jest -c jest.e2e.config.js
 */
import { describe, expect, it, jest as jestObj } from '@jest/globals';

import { createMoodeClient } from '../src/api/client';
import {
  coverArtUrl,
  getCurrentSong,
  getStatus,
  getVolumeState,
  playItem,
  seekTo,
  setVolume,
  stepVolume,
  toggleMute,
  transport,
} from '../src/api/moode';
import { liveFetch } from './liveFetch';

jestObj.setTimeout(30000);

const baseUrl = process.env.MOODE_BASE_URL;
const describeE2E = baseUrl ? describe : describe.skip;

if (!baseUrl) {
  // eslint-disable-next-line no-console
  console.warn('MOODE_BASE_URL not set — skipping e2e (needs the disposable moode-docker container)');
}

async function waitForState(
  client: ReturnType<typeof createMoodeClient>,
  state: 'play' | 'pause' | 'stop',
  timeoutMs = 10000,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if ((await getStatus(client)).state === state) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

describeE2E(`e2e playback flow against ${baseUrl}`, () => {
  const client = createMoodeClient(baseUrl!, { fetchFn: liveFetch });

  it('full session: volume -> play -> seek -> pause/resume -> stop', async () => {
    // Clean slate
    await transport(client, 'stop');
    expect((await getStatus(client)).state).toBe('stop');

    // Volume mutations round-trip through moOde (vol.sh -> MPD software mixer)
    await setVolume(client, 42);
    expect(Number((await getVolumeState(client)).volume)).toBe(42);
    await stepVolume(client, 5);
    expect(Number((await getVolumeState(client)).volume)).toBe(47);
    await stepVolume(client, -7);
    expect(Number((await getVolumeState(client)).volume)).toBe(40);
    await toggleMute(client);
    expect((await getVolumeState(client)).muted).toBe('yes');
    await toggleMute(client);
    expect((await getVolumeState(client)).muted).toBe('no');
    await setVolume(client, 50);

    // Play a seeded library track (as the Browse tab would via play_item)
    await playItem(client, 'Album One/track1.flac');
    expect(await waitForState(client, 'play')).toBe(true);

    const song = await getCurrentSong(client);
    expect(song.file).toContain('track1.flac');
    expect(song.title).toBe('Sine 440');
    expect(song.artist).toBe('Test Artist');

    // Seek, like the notification seek knob does
    await seekTo(client, song.id ?? 0, 10);
    const deadline = Date.now() + 5000;
    let elapsed = 0;
    while (Date.now() < deadline) {
      elapsed = (await getStatus(client)).elapsed ?? 0;
      if (elapsed >= 10) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    expect(elapsed).toBeGreaterThanOrEqual(10);

    // Transport
    await transport(client, 'pause');
    expect(await waitForState(client, 'pause')).toBe(true);
    await transport(client, 'toggle');
    expect(await waitForState(client, 'play')).toBe(true);
    await transport(client, 'next');
    await transport(client, 'previous');
    await transport(client, 'stop');
    expect(await waitForState(client, 'stop')).toBe(true);
  });

  it('get_currentsong (REST) reflects currentsong.txt written by the daemon', async () => {
    await playItem(client, 'Album One/track1.flac');
    expect(await waitForState(client, 'play')).toBe(true);
    // shim polls MPD once per second
    await new Promise((r) => setTimeout(r, 2500));
    const raw = (await client.rawCmd('get_currentsong')) as Record<string, string>;
    expect(String(raw.file)).toContain('track1.flac');
    expect(raw.state).toBe('play');
    await transport(client, 'stop');
  });

  it('cover art is served for the playing file', async () => {
    const res = await liveFetch(coverArtUrl(client, 'Album One/track1.flac'));
    expect(res.ok).toBe(true);
    expect(res.headers.get('content-type') ?? '').toMatch(/^image\//);
  });
});
