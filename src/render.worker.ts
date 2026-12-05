import { renderWav } from './audio';
self.onmessage = (e: MessageEvent) => { const { layers, settings, seconds } = e.data; const buffer = renderWav(layers, settings, seconds); self.postMessage(buffer, [buffer]); };
