import { describe, expect, it } from 'vitest';
import { createVideoLink, stableVideoLinkId } from './hosting';
import { samePlaybackLink } from './audioVariant';

describe('stableVideoLinkId', () => {
  it('diferencia dois links Drive com o mesmo sufixo ?usp=drivesdk', () => {
    const a =
      'https://drive.google.com/file/d/1DfzUY5gq9f4xd8zl0W536v0OMAfMVG2_/view?usp=drivesdk';
    const b =
      'https://drive.google.com/file/d/1f9TayYqD5RNgW5VRjLwciwGum5wWtkZq/view?usp=drivesdk';
    expect(stableVideoLinkId(a)).not.toBe(stableVideoLinkId(b));
    expect(stableVideoLinkId(a)).toBe('drive_1DfzUY5gq9f4xd8zl0W536v0OMAfMVG2_');
    expect(stableVideoLinkId(b)).toBe('drive_1f9TayYqD5RNgW5VRjLwciwGum5wWtkZq');
  });

  it('createVideoLink reusa id estável para a mesma URL', () => {
    const url =
      'https://drive.google.com/file/d/1DfzUY5gq9f4xd8zl0W536v0OMAfMVG2_/view?usp=drivesdk';
    const x = createVideoLink(url);
    const y = createVideoLink(url);
    expect(x.id).toBe(y.id);
  });
});

describe('samePlaybackLink', () => {
  it('não marca dois arquivos Drive distintos quando id antigo era igual', () => {
    const a = createVideoLink(
      'https://drive.google.com/file/d/1DfzUY5gq9f4xd8zl0W536v0OMAfMVG2_/view?usp=drivesdk',
    );
    const b = createVideoLink(
      'https://drive.google.com/file/d/1f9TayYqD5RNgW5VRjLwciwGum5wWtkZq/view?usp=drivesdk',
    );
    const bogusSharedId = 'link_duplicate_id';
    const current = { ...a, id: bogusSharedId };
    const alt = { ...b, id: bogusSharedId };
    expect(samePlaybackLink(current, alt)).toBe(false);
    expect(samePlaybackLink(current, current)).toBe(true);
    expect(samePlaybackLink(alt, alt)).toBe(true);
  });
});