import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSettings, saveSettings } from '../../src/modules/practice/domain/settings';

describe('practice preferences', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts with a short warm-up and restores the last exercise', () => {
    let stored: string | null = null;
    vi.stubGlobal('localStorage', {
      getItem: () => stored,
      setItem: (_key: string, value: string) => { stored = value; },
    });
    const settings = loadSettings();
    expect(settings).toMatchObject({ scalePattern: 'three', scaleDirection: 'updown' });
    const next = {
      ...settings, practiceMode: 'breath', scalePattern: 'octave',
      scaleRootMidi: 43, scaleType: 'harmonicMinor', scaleBpm: 90,
    } as const;
    saveSettings(next);
    expect(loadSettings()).toEqual(next);
  });

  it('keeps the full scale and original timing for older users', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => JSON.stringify({ scaleRootMidi: 55, scaleType: 'minor', scaleDirection: 'down' }),
    });
    expect(loadSettings()).toMatchObject({
      scaleRootMidi: 55, scaleType: 'minor', scaleDirection: 'down', scalePattern: 'full', scaleBpm: 75,
    });
  });
});
