export type PlayTvSubtitleSize = 'sm' | 'md' | 'lg';
export type PlayTvSubtitleColor = 'white' | 'yellow';

const SIZE_KEY = 'playtv-subtitle-size';
const COLOR_KEY = 'playtv-subtitle-color';

export const PLAYTV_SUBTITLE_SIZES: { id: PlayTvSubtitleSize; label: string }[] = [
  { id: 'sm', label: 'Pequena' },
  { id: 'md', label: 'Média' },
  { id: 'lg', label: 'Grande' },
];

export const PLAYTV_SUBTITLE_COLORS: { id: PlayTvSubtitleColor; label: string }[] = [
  { id: 'white', label: 'Branco' },
  { id: 'yellow', label: 'Amarelo' },
];

export function readSubtitleSize(): PlayTvSubtitleSize {
  try {
    const v = localStorage.getItem(SIZE_KEY);
    if (v === 'sm' || v === 'md' || v === 'lg') return v;
  } catch {
    /* ignore */
  }
  return 'md';
}

export function readSubtitleColor(): PlayTvSubtitleColor {
  try {
    const v = localStorage.getItem(COLOR_KEY);
    if (v === 'white' || v === 'yellow') return v;
  } catch {
    /* ignore */
  }
  return 'white';
}

export function saveSubtitleSize(size: PlayTvSubtitleSize): void {
  try {
    localStorage.setItem(SIZE_KEY, size);
  } catch {
    /* ignore */
  }
}

export function saveSubtitleColor(color: PlayTvSubtitleColor): void {
  try {
    localStorage.setItem(COLOR_KEY, color);
  } catch {
    /* ignore */
  }
}

export function playTvSubtitleWrapClassName(
  size: PlayTvSubtitleSize,
  color: PlayTvSubtitleColor,
): string {
  return `playtv-subs--size-${size} playtv-subs--color-${color}`;
}