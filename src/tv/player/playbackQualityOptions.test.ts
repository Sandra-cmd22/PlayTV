import { describe, expect, it } from 'vitest';
import {
  buildPlaybackQualityMenuOptions,
  inferQualityLabelFromLink,
} from './playbackQualityOptions';
import type { VideoLink } from '../../types/catalog';

function link(partial: Partial<VideoLink> & Pick<VideoLink, 'url'>): VideoLink {
  return {
    id: partial.id ?? partial.url,
    hosting: 'google_drive',
    ...partial,
  };
}

describe('inferQualityLabelFromLink', () => {
  it('lê selos 4K e 1080p', () => {
    expect(inferQualityLabelFromLink(link({ url: 'a', badges: ['4K'] }))).toBe('4K');
    expect(inferQualityLabelFromLink(link({ url: 'b', label: 'Filme 1080p' }))).toBe('1080p');
  });
});

describe('buildPlaybackQualityMenuOptions', () => {
  it('várias qualidades no catálogo permitem troca', () => {
    const l4 = link({ id: '4k', url: 'https://x/4k', badges: ['4K'] });
    const l1 = link({ id: 'hd', url: 'https://x/hd', label: '1080p' });
    const opts = buildPlaybackQualityMenuOptions([l4, l1], l4, '4K');
    expect(opts).toHaveLength(2);
    expect(opts[0]?.label).toContain('Melhor');
    expect(opts[0]?.selectable).toBe(true);
  });

  it('um único stream mostra só a resolução detectada', () => {
    const only = link({ id: 'one', url: 'https://x/one' });
    const opts = buildPlaybackQualityMenuOptions([only], only, '1080p');
    expect(opts).toHaveLength(1);
    expect(opts[0]?.label).toContain('1080p');
    expect(opts[0]?.selectable).toBe(false);
  });
});