import type { ResolvedSubtitleTrack } from '../../lib/subtitles';

export type MpvSubtitleApplyPayload =
  | { mode: 'off' }
  | { mode: 'url'; url: string }
  | { mode: 'vtt'; content: string };

const MAX_VTT_CHARS = 2_000_000;

/** Monta payload seguro para o main (blob → texto VTT no renderer). */
export async function resolveMpvSubtitlePayload(
  activeSubtitleId: string,
  offId: string,
  tracks: ResolvedSubtitleTrack[],
): Promise<MpvSubtitleApplyPayload> {
  if (activeSubtitleId === offId) return { mode: 'off' };
  const track = tracks.find((t) => t.id === activeSubtitleId);
  if (!track?.vttUrl) return { mode: 'off' };
  const url = track.vttUrl.trim();
  if (url.startsWith('blob:')) {
    const res = await fetch(url);
    const content = await res.text();
    if (content.length > MAX_VTT_CHARS) {
      throw new Error('mpv_subtitle_too_large');
    }
    return { mode: 'vtt', content };
  }
  return { mode: 'url', url };
}