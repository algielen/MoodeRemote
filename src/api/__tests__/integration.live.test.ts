/**
 * Live integration tests against a real moOde instance.
 *
 * These are SEPARATE from the recorded-fixture suite and only run when
 * MOODE_BASE_URL is set, e.g. against the disposable moode-docker test
 * container:
 *
 *   pwsh ../moode-docker/scripts/wslc.ps1 up
 *   $env:MOODE_BASE_URL = 'http://localhost:8080'
 *   npx jest integration.live
 *
 * Per AGENTS.md these tests are READ-ONLY: they never send side-effecting
 * commands to a live moOde. Mutating flows live in the separate e2e suite
 * (e2e/, run with `npx jest -c jest.e2e.config.js`), which must only ever
 * target the disposable docker container, never a real Pi.
 */
import { describe, expect, it } from '@jest/globals';

import { createMoodeClient } from '../client';
import { coverArtUrl, getCurrentSong, getStatus, getVolumeState } from '../moode';
import { liveFetch } from '../../../e2e/liveFetch';

const baseUrl = process.env.MOODE_BASE_URL;
const describeLive = baseUrl ? describe : describe.skip;

if (!baseUrl) {
  console.warn('MOODE_BASE_URL not set — skipping live integration tests (read-only fixture suite still runs)');
}

describeLive(`live moOde at ${baseUrl}`, () => {
  const client = createMoodeClient(baseUrl ?? '', { fetchFn: liveFetch });

  it('GET / serves the moOde web UI', async () => {
    const res = await liveFetch(`${client.baseUrl}/`);
    expect(res.ok).toBe(true);
    expect(await res.text()).toMatch(/moode/i);
  });

  it('getStatus parses a real MPD status map', async () => {
    const status = await getStatus(client);
    expect(['play', 'pause', 'stop']).toContain(status.state);
    expect(status.playlist).toBeGreaterThanOrEqual(0);
    expect(status.playlistLength).toBeGreaterThanOrEqual(0);
    expect(typeof status.repeat).toBe('boolean');
  });

  it('getCurrentSong parses a real MPD currentsong map', async () => {
    const song = await getCurrentSong(client);
    // When stopped MPD returns an empty map; every present field must be typed
    expect(typeof song.file === 'string' || song.file === undefined).toBe(true);
  });

  it('getVolumeState parses the REST get_volume object', async () => {
    const vol = await getVolumeState(client);
    expect(['yes', 'no']).toContain(vol.muted);
    // The docker test container runs mpdmixer=software, so volume is controllable
    expect(vol.can_volume).toBe(true);
    expect(vol.scope).toBe('mpd');
    expect(Number(vol.volume)).toBeGreaterThanOrEqual(0);
  });

  it('coverart.php answers with an image for a library file', async () => {
    const res = await liveFetch(coverArtUrl(client, 'Album One/track1.flac'));
    expect(res.ok).toBe(true);
    expect(res.headers.get('content-type') ?? '').toMatch(/^image\//);
  });
});
