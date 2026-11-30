import { describe, expect, it } from '@jest/globals';

import { moodeUrlFromCandidate } from '../discovery';

describe('moodeUrlFromCandidate', () => {
  it('returns null when nothing was discovered', () => {
    expect(moodeUrlFromCandidate([])).toBeNull();
  });

  it('omits the port for the standard HTTP port', () => {
    expect(moodeUrlFromCandidate([{ name: 'moode', host: '192.168.1.215', port: 80 }])).toBe(
      'http://192.168.1.215',
    );
  });

  it('keeps a non-standard port', () => {
    expect(moodeUrlFromCandidate([{ name: 'moode', host: '192.168.1.215', port: 8080 }])).toBe(
      'http://192.168.1.215:8080',
    );
  });

  it('prefers a port-80 candidate over others', () => {
    expect(
      moodeUrlFromCandidate([
        { name: 'moode-2', host: '192.168.1.216', port: 8080 },
        { name: 'moode', host: '192.168.1.215', port: 80 },
      ]),
    ).toBe('http://192.168.1.215');
  });
});
