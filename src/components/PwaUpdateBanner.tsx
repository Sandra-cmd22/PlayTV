import { useEffect, useState } from 'react';
import { activateWaitingServiceWorker, registerServiceWorker } from '../lib/pwaUpdate';
import './pwa-update.css';

export function PwaUpdateBanner() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => registerServiceWorker(setRegistration), []);

  const show = registration?.waiting && navigator.serviceWorker.controller && !dismissed;

  if (!show) return null;

  return (
    <div className="pwa-update" role="status" aria-live="polite">
      <p className="pwa-update__text">Nova versão do Play-TV disponível.</p>
      <div className="pwa-update__actions">
        <button
          type="button"
          className="pwa-update__btn pwa-update__btn--primary"
          onClick={() => activateWaitingServiceWorker(registration)}
        >
          Atualizar agora
        </button>
        <button
          type="button"
          className="pwa-update__btn pwa-update__btn--ghost"
          onClick={() => setDismissed(true)}
        >
          Depois
        </button>
      </div>
    </div>
  );
}