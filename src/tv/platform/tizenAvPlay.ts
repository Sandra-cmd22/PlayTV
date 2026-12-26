export interface TizenAvPlayHandle {
  stop: () => void;
  play: () => void;
  pause: () => void;
  seekMs: (ms: number) => void;
}

interface AvPlayApi {
  open: (url: string) => void;
  close: () => void;
  stop: () => void;
  play: () => void;
  pause: () => void;
  prepareAsync: (ok: () => void, err?: (e: unknown) => void) => void;
  setDisplayRect: (x: number, y: number, w: number, h: number) => void;
  setListener: (listener: Record<string, () => void>) => void;
  seekTo: (ms: number) => void;
  getState?: () => string;
}

declare global {
  interface Window {
    webapis?: { avplay?: AvPlayApi };
  }
}

export function tizenAvPlayAvailable(): boolean {
  return typeof window !== 'undefined' && Boolean(window.webapis?.avplay);
}

let playerObject: HTMLObjectElement | null = null;

function ensureAvPlayerObject(): HTMLObjectElement {
  if (playerObject?.isConnected) return playerObject;
  const existing = document.querySelector('object[type="application/avplayer"]');
  if (existing instanceof HTMLObjectElement) {
    playerObject = existing;
    return existing;
  }
  const obj = document.createElement('object');
  obj.type = 'application/avplayer';
  obj.setAttribute('aria-hidden', 'true');
  obj.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:0;opacity:0;pointer-events:none;';
  document.body.appendChild(obj);
  playerObject = obj;
  return obj;
}

/** Reproduz vídeo remoto com AVPlay (Samsung TV). */
export function startTizenAvPlay(
  url: string,
  onError?: (detail: unknown) => void,
): TizenAvPlayHandle | null {
  const av = window.webapis?.avplay;
  if (!av) return null;

  ensureAvPlayerObject();

  try {
    try {
      av.stop();
    } catch {
      /* idle */
    }
    try {
      av.close();
    } catch {
      /* none */
    }

    av.open(url);
    av.setListener({
      onerror: (e?: unknown) => onError?.(e),
      onstreamcompleted: () => {
        try {
          av.stop();
        } catch {
          /* ignore */
        }
      },
    });

    const w = window.innerWidth || 1920;
    const h = window.innerHeight || 1080;
    av.setDisplayRect(0, 0, w, h);

    av.prepareAsync(
      () => {
        try {
          av.play();
        } catch (e) {
          onError?.(e);
        }
      },
      (e) => onError?.(e),
    );
  } catch (e) {
    onError?.(e);
    return null;
  }

  return {
    stop: () => {
      try {
        av.stop();
      } catch {
        /* ignore */
      }
      try {
        av.close();
      } catch {
        /* ignore */
      }
    },
    play: () => {
      try {
        av.play();
      } catch {
        /* ignore */
      }
    },
    pause: () => {
      try {
        av.pause();
      } catch {
        /* ignore */
      }
    },
    seekMs: (ms: number) => {
      try {
        av.seekTo(ms);
      } catch {
        /* ignore */
      }
    },
  };
}

export function detachTizenAvPlayObject(): void {
  playerObject?.remove();
  playerObject = null;
}

/** Para reprodução nativa e remove overlays (obrigatório ao voltar ao detalhe/home). */
export function stopTizenAvPlayPlayback(): void {
  document.documentElement.classList.remove('tv-avplay-active');
  const av = window.webapis?.avplay;
  if (av) {
    try {
      av.stop();
    } catch {
      /* ignore */
    }
    try {
      av.close();
    } catch {
      /* ignore */
    }
  }
  detachTizenAvPlayObject();
}