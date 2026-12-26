import { posterForTitulo } from './mediaImages';
import type { AnyTitulo, Episodio, Filme, Serie } from '../types/catalog';

function episodioTemLink(ep: Episodio): boolean {
  return ep.links.some((l) => l.url.trim().length > 0);
}

export function tituloIncompleto(t: AnyTitulo): boolean {
  const faltas: boolean[] = [
    !t.titulo?.trim(),
    !t.sinopse?.trim(),
    !posterForTitulo(t as AnyTitulo & Record<string, unknown>)?.trim(),
    !t.tmdbId,
    t.generos.length === 0,
  ];

  if (t.tipo === 'movie') {
    faltas.push(!(t as Filme).links.some((l) => l.url.trim()));
  } else {
    const s = t as Serie;
    const temEpComLink = s.temporadas.some((temp) =>
      temp.episodios.some(episodioTemLink),
    );
    faltas.push(!temEpComLink);
  }

  return faltas.some(Boolean);
}

export function aplicarFlagIncompleto<T extends AnyTitulo>(t: T): T {
  return { ...t, incompleto: tituloIncompleto(t) };
}