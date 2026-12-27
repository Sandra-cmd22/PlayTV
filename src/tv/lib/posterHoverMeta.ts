import type { AnyTitulo } from '../../types/catalog';
import { formatRuntime } from './rows';

export function truncateSynopsis(text: string | undefined, max = 128): string {
  const t = text?.trim();
  if (!t) return '';
  if (t.length <= max) return t;
  return `${t.slice(0, max).trimEnd()}…`;
}

/** Linha curta estilo streaming (gêneros, duração, ano, tipo). */
export function posterHoverMetaParts(item: AnyTitulo): string[] {
  const tipoLabel = item.tipo === 'series' ? 'Série' : 'Filme';
  return [
  item.generos.slice(0, 2).join(' · '),
  item.duracaoMin ? formatRuntime(item.duracaoMin) : '',
  item.ano ? String(item.ano) : '',
  tipoLabel,
  ].filter(Boolean);
}