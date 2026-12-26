import type { Genero } from '../types/catalog';
import { slugify } from '../lib/slug';

const NOMES = [
  'Ação',
  'Animação',
  'Aventura',
  'Comédia',
  'Crime',
  'Documentário',
  'Drama',
  'Família',
  'Fantasia',
  'Faroeste',
  'Ficção científica',
  'Guerra',
  'História',
  'LGBT',
  'Mistério',
  'Música',
  'Romance',
  'Suspense',
  'Terror',
  'Thriller',
];

export const GENEROS_PADRAO: Genero[] = NOMES.map((nome) => ({
  id: `gen_${slugify(nome)}`,
  nome,
  slug: slugify(nome),
}));