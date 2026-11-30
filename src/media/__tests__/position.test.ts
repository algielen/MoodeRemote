import { describe, expect, it } from '@jest/globals';

import { computePositionSeconds } from '../position';

describe('computePositionSeconds', () => {
  it('returns null when elapsed is unknown', () => {
    expect(computePositionSeconds({ dataUpdatedAt: 1000, now: 2000, playing: true })).toBeNull();
  });

  it('uses elapsed as-is when paused', () => {
    expect(
      computePositionSeconds({ elapsed: 42, dataUpdatedAt: 1000, now: 9000, playing: false }),
    ).toBe(42);
  });

  it('interpolates forward while playing based on the snapshot age', () => {
    expect(
      computePositionSeconds({ elapsed: 42, dataUpdatedAt: 1000, now: 3500, playing: true }),
    ).toBeCloseTo(44.5);
  });

  it('never interpolates backwards (clock skew guard)', () => {
    expect(
      computePositionSeconds({ elapsed: 42, dataUpdatedAt: 9000, now: 1000, playing: true }),
    ).toBe(42);
  });

  it('clamps to the duration', () => {
    expect(
      computePositionSeconds({
        elapsed: 100,
        duration: 60,
        dataUpdatedAt: 1000,
        now: 2000,
        playing: true,
      }),
    ).toBeCloseTo(59.95);
  });

  it('clamps negative positions to 0', () => {
    expect(
      computePositionSeconds({ elapsed: -5, dataUpdatedAt: 1000, now: 1000, playing: false }),
    ).toBe(0);
  });
});
