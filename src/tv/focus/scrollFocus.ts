import type { RegisteredFocusNode } from './focusTypes';

export function scrollFocusIntoView(node: RegisteredFocusNode): void {
  const el = node.element;
  if (!(el instanceof HTMLElement)) return;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}