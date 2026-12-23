import { describe, expect, it } from 'vitest';
import { PitchTracker } from '../../src/modules/practice/audio/PitchTracker';

function raw(f0: number, index: number) {
  return {
    t: index * 0.02,
    wallT: index * 0.02,
    f0,
    clarity: 0.96,
    rms: 0.05,
  };
}

describe('PitchTracker', () => {
  it('reports a steady pitch', () => {
    const tracker = new PitchTracker(440);
    let frame = tracker.update(raw(440, 0));

    for (let index = 1; index < 5; index++) {
      frame = tracker.update(raw(440, index));
    }

    expect(frame.f0).toBeCloseTo(440, 2);
    expect(frame.midi).toBe(69);
    expect(Math.abs(frame.cents)).toBeLessThan(1);
  });

  it('corrects a short octave glitch', () => {
    const tracker = new PitchTracker(440);
    for (let index = 0; index < 5; index++) {
      tracker.update(raw(440, index));
    }

    const glitch = tracker.update(raw(880, 5));
    expect(glitch.f0).toBeCloseTo(440, 2);
    expect(glitch.midi).toBe(69);
  });

  it('accepts a sustained octave change instead of locking forever', () => {
    const tracker = new PitchTracker(440);
    let frame = tracker.update(raw(440, 0));
    for (let index = 1; index < 5; index++) {
      frame = tracker.update(raw(440, index));
    }
    expect(frame.midi).toBe(69);

    for (let index = 0; index < 8; index++) {
      frame = tracker.update(raw(880, 5 + index));
    }

    expect(frame.f0).toBeCloseTo(880, 2);
    expect(frame.midi).toBe(81);

    frame = tracker.update(raw(880, 13));
    expect(frame.f0).toBeCloseTo(880, 2);
    expect(frame.midi).toBe(81);
  });
});
