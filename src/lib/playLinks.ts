import { enrichVideoLinksBiblioteca, selosFromRawLink } from './bibliotecaSelos';
import { isDriveFolderUrl } from './googleDriveResolve';
import { isSubtitleLink } from './subtitles';
import { createVideoLink, parseGoogleDriveFileId, parseGoogleDriveResourceKey } from './hosting';
import type {
  AnyTitulo,
  Episodio,
  Filme,
  Serie,
  Temporada,
  VideoLink,
} from '../types/catalog';

const URL_KEYS = [
  'url',
  'link',
  'linkUrl',
  'link_url',
  'videoUrl',
  'video_url',
  'playUrl',
  'play_url',
  'playerUrl',
  'player_url',
  'streamUrl',
  'stream_url',
  'embedUrl',
  'embed_url',
  'href',
  'embed',
  'src',
  'arquivo',
  'file',
  'downloadUrl',
  'linkAssistir',
  'link_assistir',
  'googleDrive',
  'google_drive',
  'driveUrl',
  'drive_url',
] as const;

const LINK_BUCKETS = [
  'links',
  'opcoes',
  'opcao',
  'players',
  'servidores',
  'fontes',
  'sources',
  'mirrors',
  'streams',
] as const;

const IMAGE_HOST_HINTS = ['image.tmdb.org', 'imgbb.com', 'ibb.co', 'poster', 'backdrop'];

function mergeUnique(links: VideoLink[]): VideoLink[] {
  const seen = new Set<string>();
  const out: VideoLink[] = [];
  for (const l of links) {
    const u = l.url?.trim();
    if (!u || seen.has(u)) continue;
    seen.add(u);
    out.push(l);
  }
  return out;
}

function isHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

const PLAY_HOST_HINTS = [
  'drive.google',
  'docs.google',
  'gofile.io',
  'mega.nz',
  'mediafire.com',
  'youtube.com',
  'youtu.be',
  'vimeo.com',
  'streamtape',
  'dood',
  'warezcdn',
  'embed',
];

function looksLikePlayUrl(url: string): boolean {
  const lower = url.toLowerCase();
  /** Pastas Drive contam como “tem link” no catálogo (várias séries do importador). */
  if (isDriveFolderUrl(url)) return true;
  if (IMAGE_HOST_HINTS.some((h) => lower.includes(h))) return false;
  if (/\.(srt|vtt|ass|ssa|sub)(\?|#|$)/i.test(lower)) return false;
  if (/\.(jpg|jpeg|png|webp|gif|svg)(\?|#|$)/i.test(lower)) return false;
  if (/\.(mp4|webm|m3u8|mkv|m4v|mov)(\?|#|$)/i.test(lower)) return true;
  if (/drive\.google|docs\.google|gofile\.io|mega\.nz|mediafire/i.test(lower)) return true;
  if (/youtube\.com|youtu\.be|vimeo\.com/i.test(lower)) return true;
  if (lower.includes('/file/d/') || lower.includes('/open?id=') || lower.includes('export=download')) {
    return true;
  }
  if (PLAY_HOST_HINTS.some((h) => lower.includes(h))) return true;
  /** Não aceitar URL genérica (TMDB, sites aleatórios) — isso abria “página web” no iframe. */
  return false;
}

function urlFromLinkObject(item: Record<string, unknown>): string {
  const keys = ['url', 'link', 'href', 'embed', 'embedUrl', 'embed_url', 'src', 'playerUrl', 'streamUrl'];
  for (const k of keys) {
    const v = item[k];
    if (typeof v === 'string' && isHttpUrl(v)) return v.trim();
  }
  return '';
}

function labelFromLinkObject(item: Record<string, unknown>, fallback: string): string {
  const keys = ['label', 'nome', 'name', 'titulo', 'title', 'servidor', 'server'];
  for (const k of keys) {
    const v = item[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return fallback;
}

function pushFromBucket(bucket: unknown, out: VideoLink[], labelPrefix: string): void {
  if (!bucket) return;

  const add = (url: string, label: string) => {
    const clean = url.trim();
    if (!isHttpUrl(clean) || !looksLikePlayUrl(clean)) return;
    out.push(createVideoLink(clean, label || 'Assistir'));
  };

  if (Array.isArray(bucket)) {
    bucket.forEach((item, i) => {
      if (typeof item === 'string') {
        add(item, `${labelPrefix} ${i + 1}`);
      } else if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const url = urlFromLinkObject(obj);
        const label = labelFromLinkObject(obj, `${labelPrefix} ${i + 1}`);
        if (url) add(url, label);
      }
    });
    return;
  }

  if (typeof bucket === 'object') {
    for (const [key, val] of Object.entries(bucket as Record<string, unknown>)) {
      if (typeof val === 'string') add(val, key);
      else if (val && typeof val === 'object') {
        const obj = val as Record<string, unknown>;
        const url = urlFromLinkObject(obj);
        const label = labelFromLinkObject(obj, key);
        if (url) add(url, label);
      }
    }
  }
}

function linkFromRawObject(obj: Record<string, unknown>, defaultLabel: string): VideoLink | null {
  const url = urlFromLinkObject(obj);
  if (!url || !looksLikePlayUrl(url)) return null;
  const badges = selosFromRawLink(obj);
  const link = createVideoLink(url, labelFromLinkObject(obj, defaultLabel), badges.length ? badges : undefined);
  const subtitleUrl =
    typeof obj.subtitleUrl === 'string'
      ? obj.subtitleUrl.trim()
      : typeof obj.subtitle_url === 'string'
        ? obj.subtitle_url.trim()
        : '';
  const withSub = subtitleUrl ? { ...link, subtitleUrl } : link;
  const idiomaRaw = obj.idioma;
  if (idiomaRaw === 'pt-BR' || idiomaRaw === 'en' || idiomaRaw === 'unknown') {
    return { ...withSub, idioma: idiomaRaw };
  }
  return withSub;
}

/** Converte array `links` do JSON (strings ou objetos) em VideoLink[]. */
export function normalizeLinksArray(links: unknown): VideoLink[] {
  if (!Array.isArray(links)) return [];
  const out: VideoLink[] = [];
  links.forEach((item, i) => {
    if (typeof item === 'string' && isHttpUrl(item)) {
      if (looksLikePlayUrl(item)) out.push(createVideoLink(item.trim(), `Opção ${i + 1}`));
    } else if (item && typeof item === 'object') {
      const parsed = linkFromRawObject(item as Record<string, unknown>, `Opção ${i + 1}`);
      if (parsed) out.push(parsed);
    }
  });
  return enrichVideoLinksBiblioteca(mergeUnique(out));
}

/** Extrai links de reprodução de campos soltos no JSON importado (incl. formato Biblioteca). */
export function parseLinksFromRaw(
  raw: Record<string, unknown>,
  existing: VideoLink[] = [],
): VideoLink[] {
  const found: VideoLink[] = mergeUnique([
    ...normalizeLinksArray(raw.links),
    ...existing.filter((l) => l?.url?.trim()),
  ]);

  for (const key of LINK_BUCKETS) {
    pushFromBucket(raw[key], found, 'Assistir');
  }

  for (const key of URL_KEYS) {
    const v = raw[key];
    if (typeof v === 'string' && isHttpUrl(v) && looksLikePlayUrl(v)) {
      found.push(createVideoLink(v.trim(), 'Assistir'));
    }
  }

  const listCandidates = [raw.videoLinks, raw.urls, raw.linksUrl, raw.links_url];
  for (const list of listCandidates) {
    pushFromBucket(list, found, 'Assistir');
  }

  return enrichVideoLinksBiblioteca(mergeUnique(found));
}

function episodeNum(raw: Record<string, unknown>): number | undefined {
  const n = Number(
    raw.numero ?? raw.episodio ?? raw.episode ?? raw.ep ?? raw.number,
  );
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function seasonNum(raw: Record<string, unknown>): number | undefined {
  const n = Number(raw.numero ?? raw.temporada ?? raw.season ?? raw.temp ?? raw.number);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** Monta temporadas/episódios a partir de `links` no formato Biblioteca. */
export function parseTemporadasFromRaw(raw: Record<string, unknown>): Temporada[] {
  const bucket = raw.links ?? raw.opcoes ?? raw.episodios ?? raw.episodes;
  if (!bucket) return [];

  const bySeason = new Map<number, Map<number, Episodio>>();

  const addEp = (s: number, e: number, link: VideoLink) => {
    if (!bySeason.has(s)) bySeason.set(s, new Map());
    const eps = bySeason.get(s)!;
    const prev = eps.get(e);
    if (prev) {
      prev.links = mergeUnique([...prev.links, link]);
    } else {
      eps.set(e, { numero: e, links: [link] });
    }
  };

  const handleItem = (item: unknown, season = 1, episode?: number, label?: string) => {
    if (typeof item === 'string' && isHttpUrl(item) && looksLikePlayUrl(item)) {
      addEp(season, episode ?? 1, createVideoLink(item, label || 'Assistir'));
      return;
    }
    if (!item || typeof item !== 'object') return;
    const obj = item as Record<string, unknown>;
    const url = urlFromLinkObject(obj);
    if (!url || !looksLikePlayUrl(url)) return;
    const s = seasonNum(obj) ?? season;
    const ep = episodeNum(obj) ?? episode ?? 1;
    const lbl = labelFromLinkObject(obj, label || 'Assistir');
    addEp(s, ep, createVideoLink(url, lbl));
  };

  if (Array.isArray(bucket)) {
    const hasExplicitEp = bucket.some((item) => {
      if (!item || typeof item !== 'object') return false;
      const obj = item as Record<string, unknown>;
      return episodeNum(obj) != null || seasonNum(obj) != null;
    });
    if (!hasExplicitEp) {
      return [];
    }
    for (const item of bucket) {
      handleItem(item);
    }
  } else if (typeof bucket === 'object') {
    for (const [key, val] of Object.entries(bucket as Record<string, unknown>)) {
      const seasonMatch = key.match(/(\d+)/);
      const s = seasonMatch ? Number(seasonMatch[1]) : 1;
      if (Array.isArray(val)) {
        val.forEach((item, i) => handleItem(item, s, i + 1, key));
      } else {
        handleItem(val, s, 1, key);
      }
    }
  }

  if (!bySeason.size) return [];

  return Array.from(bySeason.entries())
    .sort(([a], [b]) => a - b)
    .map(([numero, epsMap]) => ({
      numero,
      episodios: Array.from(epsMap.values()).sort((a, b) => a.numero - b.numero),
    }));
}

export function playLinksForFilme(filme: Filme): VideoLink[] {
  return mergeUnique([
    ...parseLinksFromRaw(filme as unknown as Record<string, unknown>, filme.links || []),
  ]).filter((l) => looksLikePlayUrl(l.url));
}

export function playLinksForTitulo(t: AnyTitulo): VideoLink[] {
  const rec = t as unknown as Record<string, unknown>;
  if (t.tipo === 'movie') return playLinksForFilme(t as Filme);
  const serie = t as Serie;
  const out: VideoLink[] = mergeUnique([
    ...parseLinksFromRaw(rec, serie.links || []),
  ]);
  for (const temp of serie.temporadas || []) {
    for (const ep of temp.episodios || []) {
      out.push(...(ep.links || []).filter((l) => l?.url?.trim()));
    }
  }
  if (!out.length) {
    const rebuilt = parseTemporadasFromRaw(rec);
    for (const temp of rebuilt) {
      for (const ep of temp.episodios) {
        out.push(...ep.links);
      }
    }
  }
  return mergeUnique(out).filter((l) => looksLikePlayUrl(l.url));
}

/** Links para o botão Assistir: sem entradas só-legenda; arquivo Drive antes de pasta. */
export function playLinksForPlayback(t: AnyTitulo): VideoLink[] {
  const links = playLinksForTitulo(t).filter((l) => l?.url?.trim() && !isSubtitleLink(l));
  return [...links].sort((a, b) => {
    const rank = (url: string) => {
      if (isDriveFolderUrl(url)) return 3;
      if (/\/preview(?:\?|#|$)/i.test(url)) return 2;
      if (parseGoogleDriveFileId(url)) return 0;
      return 1;
    };
    return rank(a.url) - rank(b.url);
  });
}

/** Título aparece na TV só quando há pelo menos um link de reprodução (Drive, vídeo, etc.). */
export function tituloTemReproducao(t: AnyTitulo): boolean {
  return playLinksForPlayback(t).length > 0;
}

export function filtrarTitulosComReproducao(list: AnyTitulo[]): AnyTitulo[] {
  return list.filter(tituloTemReproducao);
}

export function isDirectVideoUrl(url: string): boolean {
  return /\.(mp4|webm|ogg|m4v|mov)(\?|#|$)/i.test(url);
}

export function isHlsUrl(url: string): boolean {
  return /\.m3u8(\?|#|$)/i.test(url);
}

export type PlaybackSource =
  | { kind: 'native'; src: string }
  | {
      kind: 'drive';
      fileId: string;
      driveResourceKey?: string;
      previewSrc: string;
      directSrc: string;
      streamUrls: string[];
    }
  | { kind: 'gofile'; pageUrl: string; embedSrc: string }
  | { kind: 'embed'; src: string }
  | { kind: 'external'; src: string };

/** URLs de streaming directo do Drive (ordem: mais compatível com TV/WebKit primeiro). */
export function googleDriveStreamUrls(fileId: string): string[] {
  const id = fileId.trim();
  return [
    `https://drive.usercontent.google.com/download?id=${id}&export=download&authuser=0&confirm=t`,
    `https://drive.google.com/uc?export=download&confirm=t&id=${id}`,
    `https://drive.google.com/uc?export=download&id=${id}`,
  ];
}

function gofileEmbedUrl(url: string): string {
  const m = url.match(/gofile\.io\/d\/([a-zA-Z0-9]+)/i);
  if (m) return `https://gofile.io/embed/${m[1]}`;
  return url;
}

/** Link `/preview` do Drive — player Google embutido, não stream MP4 via proxy. */
export function isGoogleDrivePreviewPlaybackUrl(url: string): boolean {
  const clean = url.trim();
  if (!parseGoogleDriveFileId(clean)) return false;
  return /\/preview(?:\?|#|$)/i.test(clean);
}

export function playbackSourceForUrl(url: string): PlaybackSource {
  const clean = url.trim();
  const driveId = parseGoogleDriveFileId(clean);
  if (driveId) {
    if (/\/preview(?:\?|#|$)/i.test(clean)) {
      return {
        kind: 'embed',
        src: `https://drive.google.com/file/d/${driveId}/preview?autoplay=1`,
      };
    }
    const streamUrls = googleDriveStreamUrls(driveId);
    const driveResourceKey = parseGoogleDriveResourceKey(clean);
    return {
      kind: 'drive',
      fileId: driveId,
      driveResourceKey,
      previewSrc: `https://drive.google.com/file/d/${driveId}/preview?autoplay=1`,
      directSrc: streamUrls[0] ?? `https://drive.google.com/uc?export=download&id=${driveId}`,
      streamUrls,
    };
  }
  if (isDirectVideoUrl(clean) || isHlsUrl(clean)) {
    return { kind: 'native', src: clean };
  }
  if (/gofile\.io/i.test(clean)) {
    return {
      kind: 'gofile',
      pageUrl: clean,
      embedSrc: gofileEmbedUrl(clean),
    };
  }
  try {
    const host = new URL(clean).hostname;
    if (host.includes('youtube.com') || host.includes('youtu.be')) {
      const ytId =
        clean.match(/[?&]v=([^&]+)/)?.[1] ||
        clean.match(/youtu\.be\/([^?&]+)/)?.[1] ||
        clean.match(/embed\/([^?&]+)/)?.[1];
      if (ytId) {
        return {
          kind: 'embed',
          src: `https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0`,
        };
      }
    }
  } catch {
    /* ignore */
  }
  return { kind: 'embed', src: clean };
}