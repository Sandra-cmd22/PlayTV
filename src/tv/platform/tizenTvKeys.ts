/**
 * Samsung Tizen TV: sem `registerKey`, setas e Enter costumam não chegar ao WebView.
 * Privilégio: http://tizen.org/privilege/tv.inputdevice
 */

const REMOTE_KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Enter',
  'Back',
  'MediaPlay',
  'MediaPause',
  'MediaPlayPause',
  'MediaStop',
  'MediaFastForward',
  'MediaRewind',
] as const;

let registered = false;

export function registerTizenTvKeys(): void {
  if (registered || typeof window === 'undefined') return;

  const dev = (window as Window & { tizen?: { tvinputdevice?: { registerKey: (k: string) => void } } })
    .tizen?.tvinputdevice;

  if (!dev?.registerKey) return;

  for (const name of REMOTE_KEYS) {
    try {
      dev.registerKey(name);
    } catch {
      /* modelo / firmware */
    }
  }
  registered = true;
}