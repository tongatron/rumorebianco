import qrcode from 'qrcode-generator';
import { useEffect, useRef, useState } from 'react';
import { platformOf } from './install';

// Installation needs HTTPS, so the code always points at the secure address.
const APP_URL = 'https://tongatron.org/rumorebianco/';
const SEEN = 'rumore.installSeen';

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

// Chrome fires this once, possibly before React mounts.
let deferred: InstallPrompt | null = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPrompt;
});

const qr = qrcode(0, 'M');
qr.addData(APP_URL);
qr.make();
const qrImage = qr.createDataURL(8, 32);

const installed = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

export function Install() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [platform] = useState(() =>
    platformOf(navigator.userAgent, navigator.maxTouchPoints),
  );
  const mobile = platform !== 'desktop';

  useEffect(() => {
    if (!mobile || installed() || localStorage.getItem(SEEN)) return;
    if (!dialog.current?.open) dialog.current?.showModal();
  }, [mobile]);

  const install = async () => {
    await deferred?.prompt();
    deferred = null;
    dialog.current?.close();
  };

  const ios = (
    <section key="ios">
      <h3>iPhone e iPad (Safari)</h3>
      <ol>
        <li>Apri il link in Safari.</li>
        <li>
          Tocca <b>Condividi</b> (il quadrato con la freccia in su).
        </li>
        <li>
          Scegli <b>Aggiungi alla schermata Home</b>, poi <b>Aggiungi</b>.
        </li>
      </ol>
    </section>
  );
  const android = (
    <section key="android">
      <h3>Android (Chrome)</h3>
      <ol>
        <li>Apri il link in Chrome.</li>
        <li>
          Tocca il menu <b>⋮</b> in alto a destra.
        </li>
        <li>
          Scegli <b>Installa app</b> o <b>Aggiungi a schermata Home</b>.
        </li>
      </ol>
    </section>
  );

  return (
    <>
      {/* Phones only get the guide, once, on the first visit. */}
      {!mobile && (
        <button
          className="text-button install-button"
          onClick={() => dialog.current?.showModal()}
        >
          Installa App PWA sul telefono
        </button>
      )}
      <dialog
        ref={dialog}
        className="install"
        aria-labelledby="install-title"
        onClose={() => localStorage.setItem(SEEN, '1')}
      >
        <h2 id="install-title">Installa App PWA sul telefono</h2>
        <p>
          {mobile
            ? 'Per un altro telefono, fai inquadrare questo codice.'
            : 'Inquadra il codice con la fotocamera del telefono.'}
        </p>
        <img src={qrImage} alt={`Codice QR per aprire ${APP_URL}`} />
        <p>
          <a href={APP_URL}>{APP_URL}</a>
        </p>
        {mobile && !window.isSecureContext && (
          <p>
            Questa connessione non è protetta.{' '}
            <a href={APP_URL}>Apri la versione sicura</a> prima di installare.
          </p>
        )}
        {/* The system in use comes first. */}
        {(platform === 'android' ? [android, ios] : [ios, android])}
        {deferred && (
          <button className="primary" onClick={install}>
            Installa ora
          </button>
        )}
        <form method="dialog">
          <button className="secondary">Chiudi</button>
        </form>
      </dialog>
    </>
  );
}
