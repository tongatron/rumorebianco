import type { Color, Layer, Settings } from './types';

const slopes: Record<Color, number> = {
  white: 0,
  pink: -3,
  brown: -6,
  gray: -4,
  blue: 3,
  violet: 6,
};
export function volumeGain(level: number) {
  return Math.pow(Math.max(0, Math.min(1, level)), 2.2);
}
export function effectiveSlope(color: Color, custom: number) {
  return slopes[color] + custom;
}
export function isCustom(color: Color, custom: number) {
  return Math.abs(effectiveSlope(color, custom) - slopes[color]) > 0.05;
}
export function colorForSlope(s: number): Color {
  if (s >= 4) return 'violet';
  if (s >= 1.5) return 'blue';
  if (s <= -4.5) return 'brown';
  if (s <= -1.5) return 'pink';
  return 'white';
}

// Two independent channels share each biquad's coefficients.
class Filter {
  b0 = 1;
  b1 = 0;
  b2 = 0;
  a1 = 0;
  a2 = 0;
  z1 = [0, 0];
  z2 = [0, 0];
  configure(
    rate: number,
    hz: number,
    q: number,
    type: 'high' | 'low' | 'peak',
    db = 0,
  ) {
    const w = 2 * Math.PI * Math.min(0.49, hz / rate),
      c = Math.cos(w),
      alpha = Math.sin(w) / (2 * Math.max(0.1, q));
    const a = 10 ** (db / 40),
      norm = 1 + alpha / a;
    this.a1 = (-2 * c) / norm;
    this.a2 = (1 - alpha / a) / norm;
    if (type === 'peak') {
      this.b0 = (1 + alpha * a) / norm;
      this.b1 = this.a1;
      this.b2 = (1 - alpha * a) / norm;
    } else {
      const sign = type === 'high' ? -1 : 1;
      this.b0 = this.b2 = (1 - sign * c) / (2 * norm);
      this.b1 = sign * 2 * this.b0;
    }
  }
  run(x: number, ch: number) {
    const y = this.b0 * x + this.z1[ch];
    this.z1[ch] = this.b1 * x - this.a1 * y + this.z2[ch];
    this.z2[ch] = this.b2 * x - this.a2 * y;
    return y;
  }
}

export class NoiseMix {
  constructor(private rate: number) {}
  private filters = Array.from({ length: 5 }, () => new Filter());
  private tracks: {
    id: number;
    level: number;
    pan: number;
    slope: number;
    target: Layer;
    tone: number;
    l: number;
    r: number;
  }[] = [];
  private gain = 0;
  private targetGain = 0;
  private width = 0;
  left = 0;
  right = 0;
  update(layers: Layer[], s: Settings) {
    this.targetGain = volumeGain(s.volume) * 0.42;
    this.width = s.stereo ? s.stereoWidth / 100 : 0;
    this.tracks = layers.map((target) => {
      const tone = effectiveSlope(target.color, s.spectralSlope);
      const old = this.tracks.find((t) => t.id === target.id);
      return {
        ...(old ?? {
          id: target.id,
          level: 0,
          pan: target.pan,
          slope: tone,
          l: 0,
          r: 0,
        }),
        target,
        tone,
      };
    });
    this.filters[0].configure(this.rate, s.highpass, s.resonance, 'high');
    this.filters[1].configure(this.rate, s.lowpass, s.resonance, 'low');
    s.eq.forEach((db, i) =>
      this.filters[i + 2].configure(this.rate, s.eqFreq[i], 0.7, 'peak', db),
    );
  }
  next() {
    let l = 0,
      r = 0;
    this.gain += (this.targetGain - this.gain) * 0.002;
    for (const t of this.tracks) {
      t.level += ((t.target.muted ? 0 : t.target.level) - t.level) * 0.002;
      t.pan += (t.target.pan - t.pan) * 0.002;
      t.slope += (t.tone - t.slope) * 0.002;
      const corr = Math.min(0.97, 0.22 + Math.max(0, -t.slope) * 0.065);
      const a = Math.random() * 2 - 1,
        b = Math.random() * 2 - 1;
      t.l += (a - t.l) * (1 - corr);
      t.r += (b - t.r) * (1 - corr);
      const boost = Math.max(0, t.slope) * 0.22;
      const pan = Math.max(-1, Math.min(1, t.pan / 100));
      l += (t.l + boost * (a - t.l)) * t.level * (1 - pan * 0.5);
      r += (t.r + boost * (b - t.r)) * t.level * (1 + pan * 0.5);
    }
    const mid = (l + r) / 2,
      side = ((l - r) * this.width) / 2;
    l = mid + side;
    r = mid - side;
    for (const f of this.filters) {
      l = f.run(l, 0);
      r = f.run(r, 1);
    }
    this.left = Math.tanh(l * this.gain);
    this.right = Math.tanh(r * this.gain);
  }
}

// Lowers a finished WAV without synthesising it again (44-byte header, PCM16).
export function scaleWav(wav: ArrayBuffer, gain: number): ArrayBuffer {
  const copy = wav.slice(0),
    samples = new Int16Array(copy, 44);
  for (let i = 0; i < samples.length; i++)
    samples[i] = Math.round(samples[i] * gain);
  return copy;
}

// iOS leaves a short gap each time a file repeats, so the player gets a long one.
// The repeats reference the same data instead of copying it.
export function longWav(wav: ArrayBuffer, times: number): Blob {
  const header = wav.slice(0, 44),
    samples = new Blob([new Uint8Array(wav, 44)]),
    view = new DataView(header);
  view.setUint32(4, 36 + samples.size * times, true);
  view.setUint32(40, samples.size * times, true);
  return new Blob([header, ...Array<Blob>(times).fill(samples)], {
    type: 'audio/wav',
  });
}

export function renderWav(
  layers: Layer[],
  settings: Settings,
  seconds = 90,
  sampleRate = 44100,
): ArrayBuffer {
  const frames = seconds * sampleRate,
    data = new Float32Array(frames * 2);
  const mix = new NoiseMix(sampleRate);
  mix.update(layers, settings);
  // Let gain ramps and filters settle before recording.
  for (let i = 0; i < sampleRate; i++) mix.next();
  for (let i = 0; i < frames; i++) {
    mix.next();
    data[i * 2] = mix.left;
    data[i * 2 + 1] = mix.right;
  }
  // The file repeats: blend what would follow the end into the start,
  // with equal power so loudness stays constant for uncorrelated noise.
  const overlap = Math.min(sampleRate * 2, frames >> 1);
  for (let i = 0; i < overlap; i++) {
    mix.next();
    const angle = ((i / overlap) * Math.PI) / 2,
      head = Math.sin(angle),
      tail = Math.cos(angle);
    data[i * 2] = data[i * 2] * head + mix.left * tail;
    data[i * 2 + 1] = data[i * 2 + 1] * head + mix.right * tail;
  }
  const bytes = new ArrayBuffer(44 + data.length * 2),
    view = new DataView(bytes);
  const write = (o: string, p: number) =>
    [...o].forEach((c, i) => view.setUint8(p + i, c.charCodeAt(0)));
  write('RIFF', 0);
  view.setUint32(4, 36 + data.length * 2, true);
  write('WAVE', 8);
  write('fmt ', 12);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  write('data', 36);
  view.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++)
    view.setInt16(
      44 + i * 2,
      Math.max(-1, Math.min(1, data[i])) * 0x7fff,
      true,
    );
  return bytes;
}
