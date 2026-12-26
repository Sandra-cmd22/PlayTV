import type { Genero } from '../types/catalog';

interface Props {
  generos: Genero[];
  value: string | null;
  onChange: (slug: string | null) => void;
}

export function GenreFilter({ generos, value, onChange }: Props) {
  return (
    <div className="genre-filter" role="group" aria-label="Filtrar por gênero">
      <button
        type="button"
        className={`chip ${!value ? 'is-active' : ''}`}
        onClick={() => onChange(null)}
      >
        Todos
      </button>
      {generos.map((g) => (
        <button
          key={g.id}
          type="button"
          className={`chip ${value === g.slug ? 'is-active' : ''}`}
          onClick={() => onChange(g.slug)}
        >
          {g.nome}
        </button>
      ))}
    </div>
  );
}