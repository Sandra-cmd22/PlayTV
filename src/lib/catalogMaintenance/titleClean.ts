const BR_RE = /<br\s*\/?>/gi;
const HTML_RE = /<[^>]+>/g;

export interface TitleCleanResult {
  titulo: string;
  tituloOriginal?: string;
  changed: boolean;
  aviso?: string;
}

/** Remove HTML/URL/lixo comum de imports PDF — não traduz títulos. */
export function cleanCatalogTitle(raw: string, tituloOriginalExistente?: string): TitleCleanResult {
  let t = raw.trim();
  const original = tituloOriginalExistente?.trim();
  if (!t) return { titulo: 'Sem título', changed: Boolean(raw), aviso: 'titulo_vazio' };

  let changed = t !== raw.trim();
  t = t.replace(BR_RE, ' ').replace(HTML_RE, ' ').replace(/\s+/g, ' ').trim();

  const urlMatch = t.match(/https?:\/\/\S+/i);
  if (urlMatch) {
    const before = t.slice(0, urlMatch.index).trim();
    const after = t.slice((urlMatch.index ?? 0) + urlMatch[0].length).trim();
    const numeroTitulo = after.match(/(?:^|\s)\d+\.\s*(.+)$/);
    if (numeroTitulo?.[1]) {
      t = numeroTitulo[1].trim();
    } else if (before && before.length > 2) {
      t = before.replace(/\s+\d+\.?\s*$/, '').trim();
    } else {
      t = before || after.split(/\s+\d+\./)[0]?.trim() || t;
    }
    changed = true;
  }

  if (/^https?:\/\//i.test(t)) {
    return {
      titulo: original || 'Revisar título',
      changed: true,
      aviso: 'titulo_era_apenas_url',
    };
  }

  t = t.replace(/\s*\(\d{4}\)\s*$/, '').trim();
  t = t.replace(/\s+1080p.*$/i, '').trim();
  t = t.replace(/\s+BluRay.*$/i, '').trim();

  if (t.length > 120) {
    t = t.slice(0, 120).trim();
    changed = true;
  }

  const outOriginal =
    original ||
    (looksEnglish(t) && !looksPortuguese(t) ? t : undefined);

  return {
    titulo: t,
    tituloOriginal: outOriginal && outOriginal !== t ? outOriginal : original,
    changed: changed || t !== raw.trim(),
  };
}

function looksEnglish(s: string): boolean {
  return /\b(the|and|of|with|night|dead|evil)\b/i.test(s);
}

function looksPortuguese(s: string): boolean {
  return /[ãõçáéíóú]|(\b(do|da|dos|das|uma|não)\b)/i.test(s);
}

export function titleNeedsCleaning(raw: string): boolean {
  return BR_RE.test(raw) || /<br/i.test(raw) || /https?:\/\//i.test(raw) || raw.length > 80;
}