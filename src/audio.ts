import type { Color, Layer, Settings } from './types';

const slopes: Record<Color,number> = { white:0, pink:-3, brown:-6, gray:-4, blue:3, violet:6 };
export function volumeGain(level: number) { return Math.pow(Math.max(0, Math.min(1, level)), 2.2); }
export function effectiveSlope(color: Color, custom: number) { return slopes[color] + custom; }
export function isCustom(color: Color, custom: number) { return Math.abs(effectiveSlope(color, custom)-slopes[color]) > .05; }
export function colorForSlope(s: number): Color { if (s >= 4) return 'violet'; if (s >= 1.5) return 'blue'; if (s <= -4.5) return 'brown'; if (s <= -1.5) return 'pink'; return 'white'; }

export function spectralSample(seed: number, slope: number, previous: number) {
  const white = ((Math.sin(seed*12.9898)*43758.5453)%1+1)%1*2-1;
  const out = previous * Math.pow(10, -slope/120) + white * (1-Math.min(.94, Math.abs(slope)/20));
  return Math.max(-1, Math.min(1, out));
}

export function renderWav(layers: Layer[], settings: Settings, seconds = 90, sampleRate = 44100): ArrayBuffer {
  const frames = seconds * sampleRate, channels = 2, data = new Float32Array(frames*channels); const states = layers.map(()=>0);
  let lowL=0, lowR=0, prevL=0, prevR=0;
  for (let i=0;i<frames;i++) { let l=0,r=0;
    layers.forEach((layer, li) => { if(layer.muted) return; const slope = effectiveSlope(layer.color, settings.spectralSlope); const x=spectralSample(i*0.0007+li*17,slope,states[li]); states[li]=x; const pan=Math.max(-1,Math.min(1,layer.pan/100)); l += x*layer.level*(1-pan*.5); r += x*layer.level*(1+pan*.5); });
    const lp = Math.min(.95, Math.max(.02, settings.lowpass/20000)); lowL += (l-lowL)*lp; lowR += (r-lowR)*lp;
    const hp = Math.min(.98, Math.max(.001, settings.highpass/20000)); const filteredL=lowL-prevL*(1-hp); const filteredR=lowR-prevR*(1-hp); prevL=lowL; prevR=lowR;
    const fade = i < sampleRate*.08 ? i/(sampleRate*.08) : i > frames-sampleRate*.08 ? (frames-i)/(sampleRate*.08) : 1; const eq = 1 + (settings.eq[0]+settings.eq[1]+settings.eq[2])/60; const gain=Math.min(.65,volumeGain(settings.master))*fade*eq*(1+settings.resonance*.03);
    data[i*2]=filteredL*gain; data[i*2+1]=filteredR*gain;
  }
  const bytes = new ArrayBuffer(44 + data.length*2), view = new DataView(bytes); const write=(o:string,p:number)=>[...o].forEach((c,i)=>view.setUint8(p+i,c.charCodeAt(0))); write('RIFF',0); view.setUint32(4,36+data.length*2,true); write('WAVE',8); write('fmt ',12); view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,2,true); view.setUint32(24,sampleRate,true); view.setUint32(28,sampleRate*4,true); view.setUint16(32,4,true); view.setUint16(34,16,true); write('data',36); view.setUint32(40,data.length*2,true); for(let i=0;i<data.length;i++) view.setInt16(44+i*2,Math.max(-1,Math.min(1,data[i]))*0x7fff,true); return bytes;
}
