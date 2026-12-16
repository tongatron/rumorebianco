import { describe, expect, it } from 'vitest';
import { colorForSlope, effectiveSlope, longWav, renderWav, scaleWav, volumeGain } from './audio';
import { defaultLayers, defaults } from './types';
describe('audio model', () => {
  it('maps colors and custom slopes', () => {
    expect(effectiveSlope('pink', 0)).toBe(-3);
    expect(colorForSlope(5)).toBe('violet');
    expect(colorForSlope(-5)).toBe('brown');
  });
  it('makes low volume settings perceptually quiet', () => {
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(0.01)).toBeLessThan(0.001);
    expect(volumeGain(1)).toBe(1);
  });
  it('renders a valid stereo wav', () => {
    const b = renderWav(defaultLayers, defaults, 1, 8000);
    expect(new TextDecoder().decode(b.slice(0, 4))).toBe('RIFF');
    expect(new DataView(b).getUint16(22, true)).toBe(2);
    expect(b.byteLength).toBe(44 + 8000 * 2 * 2);
  });
});

describe('seamless loop', () => {
  const rate = 8000;
  const wav = new DataView(renderWav(defaultLayers, defaults, 6, rate));
  const frames = 6 * rate;
  const left = (i: number) =>
    wav.getInt16(44 + ((i + frames) % frames) * 4, true);
  const rms = (from: number, length: number) => {
    let sum = 0;
    for (let i = from; i < from + length; i++) sum += left(i) ** 2;
    return Math.sqrt(sum / length);
  };
  it('keeps the same loudness across the repeat point', () => {
    const body = rms(rate * 3, rate);
    for (let from = -rate / 2; from < rate * 2.5; from += rate / 10) {
      expect(rms(from, rate / 10) / body).toBeGreaterThan(0.6);
      expect(rms(from, rate / 10) / body).toBeLessThan(1.5);
    }
  });
  it('has no click where the end meets the start', () => {
    let largest = 0;
    for (let i = 1; i < frames; i++)
      largest = Math.max(largest, Math.abs(left(i) - left(i - 1)));
    expect(Math.abs(left(0) - left(frames - 1))).toBeLessThanOrEqual(largest);
  });
});

describe('volume applied to a finished loop', () => {
  it('scales the samples and leaves header and original alone', () => {
    const wav = renderWav(defaultLayers, defaults, 1, 8000);
    const quiet = scaleWav(wav, 0.25);
    const peak = (b: ArrayBuffer) =>
      new Int16Array(b, 44).reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    expect(peak(quiet) / peak(wav)).toBeCloseTo(0.25, 2);
    expect(new Uint8Array(quiet, 0, 44)).toEqual(new Uint8Array(wav, 0, 44));
    expect(peak(wav)).toBeGreaterThan(1000);
  });
});

describe('long file for the player', () => {
  it('repeats the loop with a matching header', async () => {
    const wav = renderWav(defaultLayers, defaults, 1, 8000);
    const long = await longWav(wav, 3).arrayBuffer();
    const size = wav.byteLength - 44;
    expect(long.byteLength).toBe(44 + size * 3);
    expect(new DataView(long).getUint32(40, true)).toBe(size * 3);
    expect(new DataView(long).getUint32(4, true)).toBe(36 + size * 3);
    expect(new Uint8Array(long, 44 + size * 2)).toEqual(
      new Uint8Array(wav, 44),
    );
  });
});

describe('stereo mix', () => {
  function power(pan: number, stereo = true, width = 100) {
    const wav = new DataView(
      renderWav(
        [{ ...defaultLayers[0], pan }],
        { ...defaults, stereo, stereoWidth: width },
        1,
        8000,
      ),
    );
    let l = 0,
      r = 0,
      difference = 0;
    for (let i = 44; i < wav.byteLength; i += 4) {
      const a = wav.getInt16(i, true),
        b = wav.getInt16(i + 2, true);
      l += a * a;
      r += b * b;
      difference += Math.abs(a - b);
    }
    return { l, r, difference };
  }
  it('balances each side according to pan', () => {
    const left = power(-100),
      right = power(100);
    expect(left.l).toBeGreaterThan(5 * left.r);
    expect(right.r).toBeGreaterThan(5 * right.l);
  });
  it('outputs identical channels in mono or at zero width', () => {
    expect(power(50, false).difference).toBe(0);
    expect(power(-50, true, 0).difference).toBe(0);
    expect(power(0).difference).toBeGreaterThan(0);
  });
});
