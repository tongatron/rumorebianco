# Rumore bianco

MVP mobile-first in italiano per creare, salvare e ascoltare rumore personalizzato. Nessun login, backend o analytics.

## Avvio e verifica

```bash
npm install
npm run dev
npm test
npm run build
npm run preview
```

L'app separa l'anteprima Web Audio dal player notturno. L'anteprima usa un generatore continuo in AudioWorklet: non è un campione loopato e i cambi di colore, pendenza, layer e volume vengono inviati al generatore con una transizione morbida, senza riavviare il flusso. Il Worker genera inoltre localmente un WAV stereo di 90 secondi con giunzione morbida, che può essere esportato. A `<audio>` viene dato lo stesso audio ripetuto per un’ora, perché su iPhone ogni ripartenza del file lascia un breve stacco. Le modifiche a mix, filtri ed EQ richiedono un nuovo render del file notturno. Il volume si regola dalla schermata principale, parte dal massimo e non c'è autoplay.

Il volume master usa una curva percettiva esponenziale: l'1% non è l'1% della potenza precedente, ma viene attenuato molto di più per rendere utilizzabile la zona dei bassi volumi.

Il colore è una scorciatoia per pendenze indicative: bianco 0, rosa −3, marrone −6, grigio −4, blu +3, viola +6 dB/oct. Le pendenze sono approssimative. Anteprima e WAV usano lo stesso generatore, con filtri, equalizzatore e regolazione stereo. Il PAN bilancia ciascuno strato tra sinistra e destra. In mono il PAN è disabilitato. Il cursore continuo rende la combinazione Personalizzata quando si discosta dal preset.

## GitHub Pages

Il progetto usa `base: './'`, URL relativi per manifest e Service Worker, ed è pubblicato tramite il workflow `.github/workflows/pages.yml` su `main`.

- Repository: https://github.com/tongatron/rumorebianco
- Demo: https://tongatron.org/rumorebianco/

## Limiti e collaudo

- Timer e dissolvenza sono presenti nel modello UI ma il comportamento in background non è dichiarato affidabile finché non viene provato su iPhone reale.
- Media Session è usata dove supportata. Un browser iOS può sospendere o interrompere audio web dopo blocco, cambio app, telefonata o cambio uscita.
- La PWA è installabile/offline dopo il primo caricamento se il browser consente Service Worker.

Checklist richiesta: Safari iPhone 12 / PWA installata — schermo bloccato: NON TESTATO; cambio app: NON TESTATO; punto di loop: NON TESTATO; timer: NON TESTATO; dissolvenza: NON TESTATO; telefonata: NON TESTATO; cambio uscita: NON TESTATO; prova reale 8 ore: NON TESTATO. Se iOS interrompe l'audio, fase 2: player nativo con AVAudioSession `.playback` e background audio.

Prima della pubblicazione: controllare file tracciati con `git status --short` e `git ls-files`, verificando che non entrino credenziali, `.env`, dati personali o asset senza licenza. Il repo iniziale non aveva una licenza: proporrei MIT, ma non l'ho aggiunta senza conferma.
