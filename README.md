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

L'app separa l'anteprima Web Audio dal player notturno: il Worker genera localmente un WAV stereo di 90 secondi con giunzione morbida, che viene riprodotto da `<audio>` e può essere esportato. Le modifiche a mix, filtri ed EQ richiedono un nuovo render. Il volume iniziale è 18% e non c'è autoplay.

Il colore è una scorciatoia per pendenze indicative: bianco 0, rosa −3, marrone −6, grigio −4, blu +3, viola +6 dB/oct. “Grigio” è trattato come curva percettiva approssimata (pendenza −4 dB/oct più EQ morbida sulle alte), non come semplice colore nominale. Il cursore continuo rende la combinazione Personalizzata quando si discosta dal preset.

## GitHub Pages

Il progetto usa `base: './'`, URL relativi per manifest e Service Worker, ed è pronto per il workflow `.github/workflows/pages.yml`. Dopo aver creato il repo e impostato Pages su “GitHub Actions”, il push su `main` pubblica `dist`. Il nome/visibilità del repository e il push non sono stati scelti o eseguiti.

## Limiti e collaudo

- Timer e dissolvenza sono presenti nel modello UI ma il comportamento in background non è dichiarato affidabile finché non viene provato su iPhone reale.
- Media Session è usata dove supportata. Un browser iOS può sospendere o interrompere audio web dopo blocco, cambio app, telefonata o cambio uscita.
- La PWA è installabile/offline dopo il primo caricamento se il browser consente Service Worker.

Checklist richiesta: Safari iPhone 12 / PWA installata — schermo bloccato: NON TESTATO; cambio app: NON TESTATO; punto di loop: NON TESTATO; timer: NON TESTATO; dissolvenza: NON TESTATO; telefonata: NON TESTATO; cambio uscita: NON TESTATO; prova reale 8 ore: NON TESTATO. Se iOS interrompe l'audio, fase 2: player nativo con AVAudioSession `.playback` e background audio.

Prima della pubblicazione: controllare file tracciati con `git status --short` e `git ls-files`, verificando che non entrino credenziali, `.env`, dati personali o asset senza licenza. Il repo iniziale non aveva una licenza: proporrei MIT, ma non l'ho aggiunta senza conferma.
