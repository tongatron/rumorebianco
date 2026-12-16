import workletUrl from './noise-worklet.ts?worker&url';
import { useEffect, useRef, useState } from 'react';
import { effectiveSlope, isCustom, longWav, scaleWav, volumeGain } from './audio';
import { platformOf } from './install';
import { colorNames, defaults, defaultLayers } from './types';
import { Install } from './InstallButton';
import type { Color, Layer, Preset, Settings } from './types';

const colors: Color[] = ['white', 'pink', 'brown', 'gray', 'blue', 'violet'];
const fmt = (n: number, u = '') =>
  `${Number.isInteger(n) ? n : n.toFixed(1)}${u}`;
const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000),
    two = (n: number) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};
// iOS ignores the volume of an <audio> element: there it must be rendered in.
const liveVolume = (() => {
  const probe = document.createElement('audio');
  probe.volume = 0.5;
  return (
    probe.volume === 0.5 &&
    platformOf(navigator.userAgent, navigator.maxTouchPoints) !== 'ios'
  );
})();
// 40 repeats of 90 seconds: the player starts over once an hour.
const REPEATS = 40;
function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  unit = '',
  hint,
  display,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (n: number) => void;
  unit?: string;
  hint?: string;
  display?: string;
  disabled?: boolean;
}) {
  return (
    <label className="slider">
      <span>
        {label}
        <b>{display ?? fmt(value, unit)}</b>
      </span>
      <input
        type="range"
        disabled={disabled}
        aria-label={label}
        aria-valuetext={display ?? fmt(value, unit)}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
      />
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function App() {
  const [layers, setLayers] = useState<Layer[]>(
    () =>
      JSON.parse(localStorage.getItem('rumore.layers') || 'null') ||
      defaultLayers,
  );
  const [settings, setSettings] = useState<Settings>(() => ({
    ...defaults,
    ...JSON.parse(localStorage.getItem('rumore.settings') || '{}'),
  }));
  const [advanced, setAdvanced] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [night, setNight] = useState(false);
  const [status, setStatus] = useState('Pronto');
  const [loop, setLoop] = useState<{ data?: ArrayBuffer; key: string }>({
    key: '',
  });
  const [audioUrl, setAudioUrl] = useState('');
  const [exportUrl, setExportUrl] = useState('');
  const [presets, setPresets] = useState<Preset[]>(() =>
    JSON.parse(localStorage.getItem('rumore.presets') || '[]'),
  );
  const audio = useRef<HTMLAudioElement>(null);
  const ctx = useRef<AudioContext | undefined>(undefined);
  const previewNode = useRef<AudioWorkletNode | undefined>(undefined);
  const previewGain = useRef<GainNode | undefined>(undefined);
  const [remaining, setRemaining] = useState<number | null>(null);
  const [editFade, setEditFade] = useState(false);
  // Read through a ref so changing the fade never restarts the countdown.
  const fadeMinutes = useRef(20);
  const fadeLevel = useRef(1);
  const baseVolume = useRef(1);
  const [busy, setBusy] = useState(false);
  const audible = playing || night;
  const stereo = settings.stereo && settings.stereoWidth > 0;
  const patchLayer = (id: number, patch: Partial<Layer>) =>
    setLayers((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  const controls = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (showControls) controls.current?.scrollIntoView({ block: 'start' });
  }, [showControls]);
  const active = layers.find((l) => !l.muted) || layers[0];
  const custom = isCustom(active.color, settings.spectralSlope);
  useEffect(() => {
    localStorage.setItem('rumore.layers', JSON.stringify(layers));
    localStorage.setItem('rumore.settings', JSON.stringify(settings));
  }, [layers, settings]);
  // One countdown for both preview and night loop.
  useEffect(() => {
    const player = audio.current;
    if (!audible || settings.timer === null || !player) return;
    const minutes = settings.timer,
      end = Date.now() + minutes * 60000;
    let tick: number | undefined;
    const update = () => {
      const left = end - Date.now();
      if (left <= 0) {
        window.clearInterval(tick);
        if (night) player.pause();
        else stopPreview();
        setStatus('Timer terminato');
        return;
      }
      setRemaining(left);
      const fade = Math.min(minutes, fadeMinutes.current) * 60000,
        level = left < fade ? left / fade : 1;
      fadeLevel.current = level;
      if (night) player.volume = baseVolume.current * level;
      else if (previewGain.current && ctx.current)
        previewGain.current.gain.setTargetAtTime(
          level,
          ctx.current.currentTime,
          0.5,
        );
    };
    tick = window.setInterval(update, 1000);
    update();
    return () => {
      window.clearInterval(tick);
      fadeLevel.current = 1;
      player.volume = baseVolume.current;
      previewGain.current?.gain.setTargetAtTime(
        1,
        ctx.current?.currentTime ?? 0,
        0.05,
      );
      setRemaining(null);
    };
  }, [audible, night, settings.timer]);
  fadeMinutes.current = settings.fade;
  useEffect(() => {
    baseVolume.current = liveVolume ? volumeGain(settings.volume) : 1;
    if (audio.current)
      audio.current.volume = baseVolume.current * fadeLevel.current;
  }, [settings.volume]);
  // Always rendered at full level: volume is applied afterwards.
  const loopSettings = { ...settings, volume: 1 };
  // Where the player cannot set the volume it is written into the samples.
  const bakedGain = liveVolume ? 1 : volumeGain(settings.volume);
  useEffect(() => {
    const { data } = loop;
    if (!data) return;
    const wait = window.setTimeout(() => {
      const wav = bakedGain === 1 ? data : scaleWav(data, bakedGain);
      setAudioUrl(URL.createObjectURL(longWav(wav, REPEATS)));
      setExportUrl(URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })));
    }, 100);
    return () => window.clearTimeout(wait);
  }, [loop, bakedGain]);
  const mixKey = JSON.stringify([
    layers,
    { ...loopSettings, timer: null, fade: null },
  ]);
  const rendering = loop.key !== mixKey;
  useEffect(() => {
    let worker: Worker | undefined;
    const wait = window.setTimeout(() => {
      worker = new Worker(new URL('./render.worker.ts', import.meta.url), {
        type: 'module',
      });
      worker.onmessage = (e) => {
        setLoop({ data: e.data, key: mixKey });
        worker?.terminate();
      };
      worker.onerror = () => setStatus('Preparazione audio non riuscita');
      worker.postMessage({ layers, settings: loopSettings, seconds: 90 });
    }, 400);
    return () => {
      window.clearTimeout(wait);
      worker?.terminate();
    };
  }, [mixKey]);
  useEffect(
    () => () => {
      if (exportUrl) URL.revokeObjectURL(exportUrl);
    },
    [exportUrl],
  );
  useEffect(
    () => () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    },
    [audioUrl],
  );
  useEffect(() => {
    if (playing) previewNode.current?.port.postMessage({ layers, settings });
  }, [layers, settings, playing]);
  const updateSettings = (p: Partial<Settings>) =>
    setSettings((s) => ({ ...s, ...p }));
  const stopPreview = () => {
    previewNode.current?.port.postMessage({ stop: true });
    previewNode.current?.disconnect();
    previewNode.current = undefined;
    previewGain.current?.disconnect();
    previewGain.current = undefined;
    setPlaying(false);
    setStatus('Pronto');
  };
  const preview = async () => {
    if (night) {
      audio.current?.pause();
      return;
    }
    if (playing) {
      stopPreview();
      return;
    }
    setBusy(true);
    try {
      const c = (ctx.current ??= new AudioContext());
      await c.resume();
      await c.audioWorklet.addModule(workletUrl);
      const n = new AudioWorkletNode(c, 'rumore-noise', {
        outputChannelCount: [2],
      });
      n.port.postMessage({ layers, settings });
      const gain = c.createGain();
      n.connect(gain).connect(c.destination);
      previewGain.current = gain;
      previewNode.current = n;
      setPlaying(true);
    } catch {
      setStatus('Anteprima non disponibile in questo browser');
    } finally {
      setBusy(false);
    }
  };
  const playLoop = () => {
    audio.current?.play().catch(() => {
      setNight(false);
      setStatus('Tocca di nuovo per avviare');
    });
  };
  useEffect(() => {
    if (night && audioUrl) playLoop();
  }, [audioUrl]);
  // Called straight from the tap: iOS only starts audio inside a gesture.
  const startNight = () => {
    if (night) {
      setNight(false);
      audio.current?.pause();
      return;
    }
    stopPreview();
    setNight(true);
    playLoop();
  };
  const save = () => {
    const name = prompt('Nome del preset', 'Notte morbida');
    if (!name) return;
    const next = [
      ...presets,
      { name, layers, settings, updated: new Date().toISOString() },
    ];
    setPresets(next);
    localStorage.setItem('rumore.presets', JSON.stringify(next));
  };
  const reset = () => {
    setLayers(defaultLayers);
    setSettings(defaults);
    setStatus('Valori iniziali ripristinati');
  };
  const exportJson = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ layers, settings }, null, 2)], {
        type: 'application/json',
      }),
    );
    a.download = 'rumore-preset.json';
    a.click();
  };
  const importJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      try {
        const x = JSON.parse(String(r.result));
        if (
          !Array.isArray(x.layers) ||
          !x.layers.length ||
          x.layers.length > 3 ||
          !x.layers.every(
            (l: Layer) =>
              colors.includes(l.color) &&
              Number.isFinite(l.level) &&
              Number.isFinite(l.pan),
          ) ||
          !x.settings ||
          !Array.isArray(x.settings.eq) ||
          x.settings.eq.length !== 3 ||
          !x.settings.eq.every(Number.isFinite)
        )
          throw new Error();
        setLayers(x.layers);
        setSettings({ ...defaults, ...x.settings });
        setStatus('Preset importato');
      } catch {
        setStatus('JSON non valido');
      }
    };
    r.readAsText(f);
  };
  return (
    <main>
      <header>
        <div>
          <h1>Rumore Bianco</h1>
        </div>
        {showControls && (
          <button className="icon listen" disabled={busy} onClick={preview}>
            {audible ? '■ Ferma' : '▶ Anteprima'}
          </button>
        )}
        <button
          className="icon"
          aria-expanded={showControls}
          onClick={() => {
            if (showControls) window.scrollTo(0, 0);
            setShowControls(!showControls);
          }}
          aria-label={showControls ? 'Nascondi controlli' : 'Apri controlli'}
        >
          {showControls ? 'Chiudi' : 'Controlli'}
        </button>
      </header>
      <Install />
      <section className="hero">
        <button
          disabled={busy || (!playing && !audioUrl)}
          onClick={playing ? preview : startNight}
          className={`orb ${active.color} ${audible ? 'pulse' : ''}`}
          aria-label={
            night
              ? 'Ferma riproduzione notturna'
              : playing
                ? 'Ferma anteprima'
                : 'Avvia riproduzione notturna'
          }
        >
          <svg
            width="48"
            height="48"
            viewBox="0 0 48 48"
            fill="currentColor"
            aria-hidden="true"
          >
            {audible ? (
              <rect x="12" y="12" width="24" height="24" rx="5" />
            ) : (
              <path d="M15 10 Q15 6 19 8 L42 22 Q45 24 42 26 L19 40 Q15 42 15 38Z" />
            )}
          </svg>
        </button>
        <h2>Rumore {colorNames[active.color].toLowerCase()}</h2>
        <div className="quick-colors" aria-label="Scegli colore">
          {colors.map((c) => (
            <button
              key={c}
              className={`color-dot ${active.color === c ? 'selected' : ''} ${c}`}
              onClick={() =>
                setLayers((ls) =>
                  ls.map((l) => (l.id === active.id ? { ...l, color: c } : l)),
                )
              }
              aria-pressed={active.color === c}
              aria-label={colorNames[c]}
              title={colorNames[c]}
            />
          ))}
        </div>
        <p role="status" className="muted">
          {night
            ? rendering
              ? 'Aggiorno il suono…'
              : 'Riproduzione notturna'
            : playing
              ? 'Anteprima in riproduzione'
              : audioUrl
                ? status
                : 'Preparazione…'}
        </p>
        <div className="hero-volume">
          <Slider
            label="Volume"
            value={Math.round(settings.volume * 100)}
            min={0}
            max={100}
            unit="%"
            hint={
              liveVolume
                ? undefined
                : 'Puoi usare anche i tasti del telefono.'
            }
            onChange={(v) => updateSettings({ volume: v / 100 })}
          />
        </div>
        <div className="timer hero-timer">
          <b>
            {remaining !== null
              ? `Si spegne tra ${clock(remaining)}`
              : 'Timer'}
          </b>
          <div role="group" aria-label="Timer di spegnimento">
            {[null, 30, 60, 120, 240, 480].map((t) => (
              <button
                key={String(t)}
                className={settings.timer === t ? 'selected' : ''}
                aria-pressed={settings.timer === t}
                onClick={() => updateSettings({ timer: t })}
              >
                {t === null ? 'No' : t === 30 ? '30 min' : `${t / 60}h`}
              </button>
            ))}
          </div>
          {settings.timer !== null && (
            <>
              <p className="fade-line">
                {settings.fade
                  ? `Dissolvenza negli ultimi ${Math.min(settings.timer, settings.fade)} min`
                  : 'Senza dissolvenza'}
                <button
                  className="link-button"
                  aria-expanded={editFade}
                  onClick={() => setEditFade(!editFade)}
                >
                  {editFade ? 'Fatto' : 'Modifica'}
                </button>
              </p>
              {editFade && (
                <div role="group" aria-label="Durata della dissolvenza">
                  {[0, 5, 10, 20, 30, 60].map((m) => (
                    <button
                      key={m}
                      className={settings.fade === m ? 'selected' : ''}
                      aria-pressed={settings.fade === m}
                      disabled={m > settings.timer!}
                      onClick={() => updateSettings({ fade: m })}
                    >
                      {m ? `${m} min` : 'No'}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </section>
      {showControls && (
        <div className="controls" ref={controls}>
          <section className="card">
            <div className="section-title">
              <div>
                <span className="kicker">COLORE DEL SUONO</span>
                <h2>
                  {colorNames[active.color]}{' '}
                  {custom && <small>· Personalizzato</small>}
                </h2>
              </div>
              <div className="control-actions">
                <span className="pill">
                  {fmt(
                    effectiveSlope(active.color, settings.spectralSlope),
                    ' dB/oct',
                  )}
                </span>
              </div>
            </div>
            <div className="chips">
              {colors.map((c) => (
                <button
                  key={c}
                  className={active.color === c ? 'selected' : ''}
                  onClick={() =>
                    setLayers((ls) =>
                      ls.map((l) =>
                        l.id === active.id ? { ...l, color: c } : l,
                      ),
                    )
                  }
                >
                  {colorNames[c]}
                </button>
              ))}
            </div>
            <Slider
              label="Pendenza spettrale"
              value={settings.spectralSlope}
              min={-6}
              max={6}
              step={0.5}
              unit=" dB/oct"
              onChange={(v) => updateSettings({ spectralSlope: v })}
            />
            <p className="hint">
              Regola tutti gli strati. Verso sinistra il suono diventa più cupo,
              verso destra più brillante. A zero mantieni il timbro del colore
              scelto.
            </p>
          </section>
          <section className="card">
            <div className="section-title">
              <div>
                <span className="kicker">MIXER</span>
                <h2>
                  {layers.length} {layers.length === 1 ? 'strato' : 'strati'}
                </h2>
              </div>
              <button
                className="text-button"
                disabled={layers.length >= 3}
                onClick={() =>
                  setLayers([
                    ...layers,
                    {
                      id: Date.now(),
                      color: 'brown',
                      level: 0.5,
                      pan: 0,
                      muted: false,
                    },
                  ])
                }
              >
                + Aggiungi
              </button>
            </div>
            {layers.map((l) => (
              <div className="layer" key={l.id}>
                <button
                  className={`mute ${l.muted ? 'on' : ''}`}
                  onClick={() =>
                    setLayers((ls) =>
                      ls.map((x) =>
                        x.id === l.id ? { ...x, muted: !x.muted } : x,
                      ),
                    )
                  }
                >
                  {l.muted ? 'OFF' : 'ON'}
                </button>
                <div className="layer-main">
                  <div className="layer-heading">
                    <select
                      aria-label="Colore dello strato"
                      value={l.color}
                      onChange={(e) =>
                        patchLayer(l.id, { color: e.target.value as Color })
                      }
                    >
                      {colors.map((c) => (
                        <option key={c} value={c}>
                          {colorNames[c]}
                        </option>
                      ))}
                    </select>
                    {layers.length > 1 && (
                      <button
                        className="text-button"
                        onClick={() =>
                          setLayers((ls) => ls.filter((x) => x.id !== l.id))
                        }
                      >
                        Rimuovi
                      </button>
                    )}
                  </div>
                  <Slider
                    label="Volume dello strato"
                    min={0}
                    max={100}
                    unit="%"
                    value={Math.round(l.level * 100)}
                    onChange={(v) => patchLayer(l.id, { level: v / 100 })}
                  />
                  <Slider
                    label="Posizione (PAN)"
                    min={-100}
                    max={100}
                    value={l.pan}
                    disabled={!stereo}
                    display={
                      !stereo
                        ? 'Mono'
                        : l.pan === 0
                          ? 'Centro'
                          : (l.pan < 0 ? 'Sinistra ' : 'Destra ') +
                            Math.abs(l.pan)
                    }
                    onChange={(pan) => patchLayer(l.id, { pan })}
                  />
                  <div className="pan-scale">
                    Sinistra
                    <button
                      disabled={!stereo}
                      onClick={() => patchLayer(l.id, { pan: 0 })}
                    >
                      Centra
                    </button>
                    Destra
                  </div>
                </div>
              </div>
            ))}
            <p className="hint">
              {stereo
                ? 'Il PAN sposta un singolo strato tra sinistra e destra. A zero i due lati hanno lo stesso peso. In cuffia, prova a spostare il rosa a sinistra e il marrone a destra.'
                : 'In mono i due lati suonano uguali. Per usare il PAN, attiva Stereo e alza l’ampiezza nei controlli avanzati.'}
            </p>
          </section>
          <button
            className="text-button expand"
            aria-expanded={advanced}
            onClick={() => setAdvanced(!advanced)}
          >
            {advanced
              ? '− Nascondi controlli avanzati'
              : '+ Avanzati · Filtri, equalizzatore e stereo'}
          </button>{' '}
          {advanced && (
            <section className="card advanced">
              <div className="section-title">
                <div>
                  <span className="kicker">CONTROLLI AVANZATI</span>
                  <h2>Modella il mix</h2>
                </div>
                <button className="text-button" onClick={reset}>
                  Ripristina
                </button>
              </div>
              <Slider
                label="Passa-alto"
                hint="Attenua i bassi sotto questa frequenza. Alza il valore per ridurre il rombo."
                value={settings.highpass}
                min={20}
                max={2000}
                unit=" Hz"
                onChange={(v) => updateSettings({ highpass: v })}
              />
              <Slider
                label="Passa-basso"
                hint="Attenua gli alti sopra questa frequenza. Abbassa il valore per smorzare il fruscio."
                value={settings.lowpass}
                min={1000}
                max={20000}
                unit=" Hz"
                onChange={(v) => updateSettings({ lowpass: v })}
              />
              <Slider
                label="Risonanza"
                hint="Valori più alti mettono in risalto le frequenze vicine ai due tagli."
                value={settings.resonance}
                min={0.1}
                max={2}
                step={0.1}
                unit=" Q"
                onChange={(v) => updateSettings({ resonance: v })}
              />
              <div className="eq">
                <h3>Equalizzatore a tre bande</h3>
                <p className="hint">
                  A zero il suono resta invariato. Aumenta i bassi per dare
                  corpo, i medi per dare presenza o gli alti per aggiungere
                  brillantezza.
                </p>
                {settings.eq.map((v, i) => (
                  <Slider
                    key={i}
                    label={['Bassi', 'Medi', 'Alti'][i]}
                    value={v}
                    min={-12}
                    max={12}
                    unit=" dB"
                    onChange={(n) =>
                      updateSettings({
                        eq: settings.eq.map((x, j) => (j === i ? n : x)) as [
                          number,
                          number,
                          number,
                        ],
                      })
                    }
                  />
                ))}
              </div>
              <label className="switchline">
                Stereo{' '}
                <input
                  type="checkbox"
                  checked={settings.stereo}
                  onChange={(e) => updateSettings({ stereo: e.target.checked })}
                />
              </label>
              <Slider
                label="Ampiezza stereo"
                disabled={!settings.stereo}
                hint="A zero senti lo stesso suono da entrambi i lati. Aumenta il valore per separare i canali e rendere più evidente il PAN."
                value={settings.stereoWidth}
                min={0}
                max={100}
                unit="%"
                onChange={(v) => updateSettings({ stereoWidth: v })}
              />
            </section>
          )}
          <section className="card night">
            <span className="kicker">RIPRODUZIONE NOTTURNA</span>
            <h2>Ascolto in loop</h2>
            <p className="muted">
              Ripete 90 secondi di audio, anche a schermo bloccato. Parte anche
              dal tasto grande. L’anteprima in alto serve solo a provare il mix:
              il telefono può fermarla.
            </p>
            <div className="night-row">
              <button
                className="primary"
                disabled={!audioUrl}
                onClick={startNight}
              >
                {night ? 'Ferma loop' : audioUrl ? 'Avvia loop' : 'Preparazione…'}
              </button>
              {audioUrl && !rendering && (
                <a
                  className="secondary"
                  href={exportUrl}
                  download="rumore-notturno.wav"
                >
                  Esporta WAV
                </a>
              )}
            </div>
            <p className="hint">
              Su iPhone, timer e dissolvenza a schermo bloccato non sono stati
              verificati.
            </p>
          </section>
          <section className="card tools">
            <div className="section-title">
              <div>
                <span className="kicker">PRESET LOCALI</span>
                <h2>Salva la tua notte</h2>
              </div>
              <button className="primary small" onClick={save}>
                Salva preset
              </button>
            </div>
            {presets.length > 0 && (
              <select
                onChange={(e) => {
                  const p = presets[+e.target.value];
                  if (p) {
                    setLayers(p.layers);
                    setSettings({ ...defaults, ...p.settings });
                  }
                }}
              >
                <option>Ripristina un preset…</option>
                {presets.map((p, i) => (
                  <option key={i} value={i}>
                    {p.name}
                  </option>
                ))}
              </select>
            )}
            <div className="actions">
              <button className="secondary" onClick={exportJson}>
                Esporta JSON
              </button>
              <label className="secondary">
                Importa JSON
                <input
                  type="file"
                  accept="application/json"
                  onChange={importJson}
                />
              </label>
            </div>
          </section>
        </div>
      )}
      <footer>
        Audio generato localmente · nessun account · nessun analytics
      </footer>
      <audio
        ref={audio}
        src={audioUrl || undefined}
        loop
        onPlay={() => {
          stopPreview();
          setNight(true);
          if ('mediaSession' in navigator)
            navigator.mediaSession.metadata = new MediaMetadata({
              title: 'Rumore personalizzato',
              artist: 'Rumore bianco',
            });
        }}
        onPause={() => setNight(false)}
      />
    </main>
  );
}
