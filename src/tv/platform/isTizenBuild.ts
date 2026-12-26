/** Verdadeiro no bundle `vite build --mode tizen` ou em runtime WebWidget Tizen. */
export function isTizenBuild(): boolean {
  if (import.meta.env.VITE_PLATFORM === 'tizen') return true;
  return typeof window !== 'undefined' && typeof (window as Window & { tizen?: unknown }).tizen !== 'undefined';
}