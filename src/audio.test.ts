import { describe, expect, it } from 'vitest';
import { colorForSlope, effectiveSlope, renderWav, volumeGain } from './audio';
import { defaultLayers, defaults } from './types';
describe('audio model',()=>{it('maps colors and custom slopes',()=>{expect(effectiveSlope('pink',0)).toBe(-3);expect(colorForSlope(5)).toBe('violet');expect(colorForSlope(-5)).toBe('brown')});it('makes low volume settings perceptually quiet',()=>{expect(volumeGain(0)).toBe(0);expect(volumeGain(.01)).toBeLessThan(.001);expect(volumeGain(1)).toBe(1)});it('renders a valid stereo wav',()=>{const b=renderWav(defaultLayers,defaults,1,8000);expect(new TextDecoder().decode(b.slice(0,4))).toBe('RIFF');expect(new DataView(b).getUint16(22,true)).toBe(2);expect(b.byteLength).toBe(44+8000*2*2)});});
