export type Color = 'white'|'pink'|'brown'|'gray'|'blue'|'violet';
export type Layer = { id: number; color: Color; level: number; pan: number; muted: boolean };
export type Settings = { spectralSlope: number; master: number; stereo: boolean; stereoWidth: number; highpass: number; lowpass: number; resonance: number; eq: [number,number,number]; eqFreq: [number,number,number]; timer: number|null; fade: number };
export type Preset = { name: string; layers: Layer[]; settings: Settings; updated: string };
export const colorNames: Record<Color,string> = { white:'Bianco', pink:'Rosa', brown:'Marrone', gray:'Grigio', blue:'Blu', violet:'Viola' };
export const defaults: Settings = { spectralSlope: 0, master: .18, stereo: true, stereoWidth: 80, highpass: 20, lowpass: 18000, resonance: .7, eq: [0,0,0], eqFreq: [160,1000,6000], timer: null, fade: 20 };
export const defaultLayers: Layer[] = [{id:1,color:'pink',level:1,pan:0,muted:false}];
