export type PwaUpdateHandler = (registration: ServiceWorkerRegistration) => void;

let reloadScheduled = false;

function notifyIfWaiting(reg: ServiceWorkerRegistration, onUpdate: PwaUpdateHandler): void {
  if (reg.waiting && navigator.serviceWorker.controller) {
    onUpdate(reg);
  }
}

/** Regista o SW em produção, verifica updates e pede reload após ativação. */
export function registerServiceWorker(onUpdate: PwaUpdateHandler): () => void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return () => {};
  }

  const onControllerChange = () => {
    if (reloadScheduled) return;
    reloadScheduled = true;
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);

  const register = async (): Promise<() => void> => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      });

      notifyIfWaiting(reg, onUpdate);

      reg.addEventListener('updatefound', () => {
        const installing = reg.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') {
            notifyIfWaiting(reg, onUpdate);
          }
        });
      });

      const checkForUpdates = () => {
        void reg.update().catch(() => {});
      };

      checkForUpdates();
      const intervalId = window.setInterval(checkForUpdates, 60 * 60 * 1000);
      const onVisibility = () => {
        if (document.visibilityState === 'visible') checkForUpdates();
      };
      const onFocus = () => checkForUpdates();

      document.addEventListener('visibilitychange', onVisibility);
      window.addEventListener('focus', onFocus);

      return () => {
        window.clearInterval(intervalId);
        document.removeEventListener('visibilitychange', onVisibility);
        window.removeEventListener('focus', onFocus);
      };
    } catch {
      return () => {};
    }
  };

  let disposeReg: (() => void) | undefined;

  const boot = () => {
    void register().then((dispose) => {
      disposeReg = dispose;
    });
  };

  if (document.readyState === 'complete') {
    boot();
  } else {
    window.addEventListener('load', boot, { once: true });
  }

  return () => {
    navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
    disposeReg?.();
  };
}

/** Ativa o worker em espera (nova versão) — o reload vem no `controllerchange`. */
export function activateWaitingServiceWorker(reg: ServiceWorkerRegistration): void {
  if (!reg.waiting) return;
  reg.waiting.postMessage({ type: 'SKIP_WAITING' });
}