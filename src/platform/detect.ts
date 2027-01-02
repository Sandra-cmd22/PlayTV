/** Ambiente de execução do Play-TV (expandido nas fases desktop/Android). */
export type PlayTvPlatform = 'web' | 'electron' | 'capacitor-android';

export interface PlayTvPlatformInfo {
  platform: PlayTvPlatform;
  /** Renderer Electron (futuro). */
  isElectron: boolean;
  /** Capacitor no Android (futuro). */
  isCapacitorAndroid: boolean;
}

function hasCapacitorAndroid(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as Window & { Capacitor?: { getPlatform?: () => string } }).Capacitor;
  try {
    return cap?.getPlatform?.() === 'android';
  } catch {
    return false;
  }
}

function hasElectronRenderer(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as Window & { electronAPI?: unknown; process?: { type?: string } };
  if (w.electronAPI) return true;
  return w.process?.type === 'renderer';
}

/** Detecta a plataforma atual (somente `web` na Fase 2 / PWA). */
export function detectPlayTvPlatform(): PlayTvPlatformInfo {
  const isElectron = hasElectronRenderer();
  const isCapacitorAndroid = hasCapacitorAndroid();
  let platform: PlayTvPlatform = 'web';
  if (isCapacitorAndroid) platform = 'capacitor-android';
  else if (isElectron) platform = 'electron';
  return { platform, isElectron, isCapacitorAndroid };
}