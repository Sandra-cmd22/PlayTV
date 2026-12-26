/** Estado de foco fora do React — evita re-render da árvore a cada seta. */
import type { FocusScope } from './focusTypes';

export const TV_FOCUSED_ATTR = 'data-tv-focused';

let focusedId: string | null = null;
let scope: FocusScope = 'sidebar';
let previousVisualEl: HTMLElement | null = null;

const idListeners = new Set<() => void>();

export function getFocusScope(): FocusScope {
  return scope;
}

export function setFocusScope(next: FocusScope): void {
  scope = next;
}

export function getFocusedId(): string | null {
  return focusedId;
}

export function setFocusedId(next: string | null): void {
  if (focusedId === next) return;
  focusedId = next;
  idListeners.forEach((l) => l());
}

export function subscribeFocusedId(listener: () => void): () => void {
  idListeners.add(listener);
  return () => idListeners.delete(listener);
}

export function applyFocusVisual(el: HTMLElement | null): void {
  if (previousVisualEl && previousVisualEl !== el) {
    previousVisualEl.removeAttribute(TV_FOCUSED_ATTR);
  }
  if (el) {
    el.setAttribute(TV_FOCUSED_ATTR, '');
    previousVisualEl = el;
  } else if (previousVisualEl) {
    previousVisualEl.removeAttribute(TV_FOCUSED_ATTR);
    previousVisualEl = null;
  }
}

export function clearFocusVisual(): void {
  applyFocusVisual(null);
}