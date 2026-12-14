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

  if (installed()) return null;

  const install = async () => {
    await deferred?.prompt();
    deferred = null;
    dialog.current?.close();
  };

  return (
    <>
      <button
        className="text-button install-button"
        onClick={() => dialog.current?.showModal()}
      >
        Installa sul tuo telefono
      </button>
      <dialog
        ref={dialog}
        className="install"
        aria-labelledby="install-title"
        onClose={() => localStorage.setItem(SEEN, '1')}
      >
        <h2 id="install-title">Installa sul tuo telefono</h2>
        {platform === 'ios' && (
          <ol>
            <li>Apri questa pagina in Safari.</li>
            <li>
              Tocca <b>Condividi</b> (il quadrato con la freccia in su).
            </li>
            <li>
              Scegli <b>Aggiungi alla schermata Home</b>, poi <b>Aggiungi</b>.
            </li>
          </ol>
        )}
        {platform === 'android' && (
          <>
            <ol>
              <li>Apri questa pagina in Chrome.</li>
              <li>
                Tocca il menu <b>⋮</b> in alto a destra.
              </li>
              <li>
                Scegli <b>Installa app</b> o <b>Aggiungi a schermata Home</b>.
              </li>
            </ol>
            {deferred && (
              <button className="primary" onClick={install}>
                Installa ora
              </button>
            )}
          </>
        )}
        {mobile && !window.isSecureContext && (
          <p>
            Questa connessione non è protetta.{' '}
            <a href={APP_URL}>Apri la versione sicura</a> prima di installare.
          </p>
        )}
        {!mobile && (
          <>
            <p>Inquadra il codice con la fotocamera del telefono.</p>
            <img src={qrImage} alt={`Codice QR per aprire ${APP_URL}`} />
            <p>
              <a href={APP_URL}>{APP_URL}</a>
            </p>
            <p className="hint">
              Sul telefono troverai le istruzioni per aggiungere l’app alla
              schermata Home.
            </p>
          </>
        )}
        <form method="dialog">
          <button className="secondary">Chiudi</button>
        </form>
      </dialog>
    </>
  );
}
