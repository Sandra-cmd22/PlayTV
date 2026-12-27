/** Idiomas de áudio reconhecíveis no catálogo / player. */
export type AudioIdioma = 'pt-BR' | 'en' | 'unknown';

const GENERIC_LABEL =
  /^(assistir|assistir\s*[·•\-–].*|op[cç][aã]o\s*\d+)$/i;

export function isGenericPlaybackLabel(label: string | undefined): boolean {
  const t = label?.trim() || '';
  if (!t) return true;
  return GENERIC_LABEL.test(t);
}

/** Só infere idioma com evidência explícita — nunca adivinha por defeito. */
export function inferAudioIdiomaFromLink(
  label: string | undefined,
  badges?: string[],
  url?: string,
): AudioIdioma | undefined {
  const explicit = parseExplicitIdioma(label);
  if (explicit) return explicit;

  const text = `${label || ''} ${(badges || []).join(' ')}`.toLowerCase();
  if (/dublad|\bdub\b|portugu[eê]s|\bpt-br\b|\bnacional\b/.test(text)) return 'pt-BR';
  if (/ingl[eê]s|\benglish\b|\boriginal\b|legendado/.test(text)) return 'en';

  const u = (url || '').toLowerCase();
  if (/dublad|\bdub\b|\.pt\.|_pt_/.test(u)) return 'pt-BR';
  if (/\.en\.|_en_|english|ingl/.test(u)) return 'en';

  return undefined;
}

function parseExplicitIdioma(label: string | undefined): AudioIdioma | undefined {
  const t = label?.trim().toLowerCase() || '';
  if (t === 'português' || t === 'portugues' || t === 'pt-br' || t === 'dublado') return 'pt-BR';
  if (t === 'inglês' || t === 'ingles' || t === 'english' || t === 'en') return 'en';
  if (t === 'áudio não identificado' || t === 'audio nao identificado') return 'unknown';
  return undefined;
}

export function audioMenuLabelFromIdioma(idioma: AudioIdioma | undefined): string {
  if (idioma === 'pt-BR') return 'Português';
  if (idioma === 'en') return 'Inglês';
  return 'Áudio não identificado';
}