import { NoiseMix } from './audio';
declare const sampleRate: number;
declare class AudioWorkletProcessor {
  port: MessagePort;
}
declare function registerProcessor(
  name: string,
  ctor: typeof AudioWorkletProcessor,
): void;

class RumoreNoise extends AudioWorkletProcessor {
  mix = new NoiseMix(sampleRate);
  stopped = false;
  constructor() {
    super();
    this.port.onmessage = ({ data }) => {
      if (data.stop) this.stopped = true;
      else this.mix.update(data.layers, data.settings);
    };
  }
  process(_: unknown, outputs: Float32Array[][]) {
    if (this.stopped) return false;
    const [left, right] = outputs[0];
    for (let i = 0; i < left.length; i++) {
      this.mix.next();
      left[i] = this.mix.left;
      right[i] = this.mix.right;
    }
    return true;
  }
}
registerProcessor('rumore-noise', RumoreNoise);
