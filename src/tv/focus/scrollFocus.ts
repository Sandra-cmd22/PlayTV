import { isTizenBuild } from '../platform/isTizenBuild';
import type { RegisteredFocusNode } from './focusTypes';

/** Scroll instantâneo na TV; smooth scroll custa caro na WebView Samsung. */
export function scrollFocusIntoView(node: RegisteredFocusNode): void {
  const el = node.element;
  const smooth = !isTizenBuild();

  el.scrollIntoView({
    block: 'nearest',
    inline: 'nearest',
    behavior: smooth ? 'smooth' : 'auto',
  });

  if (node.region === 'poster' && node.posterLayout === 'carousel') {
    const track = node.getScrollTrack?.() ?? el.parentElement;
    if (track && track.scrollWidth > track.clientWidth) {
      const left = el.offsetLeft - track.clientWidth / 2 + el.offsetWidth / 2;
      track.scrollTo({ left: Math.max(0, left), behavior: smooth ? 'smooth' : 'auto' });
    }
  }

  const browse = el.closest('.tv-browse-scroll, .tv-rows-scroll');
  if (browse && browse instanceof HTMLElement) {
    const rect = el.getBoundingClientRect();
    const parent = browse.getBoundingClientRect();
    if (rect.bottom > parent.bottom - 24) {
      browse.scrollBy({
        top: rect.bottom - parent.bottom + 48,
        behavior: smooth ? 'smooth' : 'auto',
      });
    } else if (rect.top < parent.top + 24) {
      browse.scrollBy({
        top: rect.top - parent.top - 48,
        behavior: smooth ? 'smooth' : 'auto',
      });
    }
  }
}