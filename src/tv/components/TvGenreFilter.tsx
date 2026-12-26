import type { Ref } from 'react';
import type { Genero } from '../../types/catalog';
import { useFocusable } from '../focus/useFocusable';

interface Props {
  generos: Genero[];
  value: string | null;
  onChange: (slug: string | null) => void;
}

function GenreChip({
  focusId,
  order,
  label,
  active,
  onSelect,
}: {
  focusId: string;
  order: number;
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  const f = useFocusable(
    focusId,
    {
      scope: 'browse',
      region: 'genreFilter',
      order,
      onActivate: onSelect,
    },
    [onSelect],
  );
  return (
    <button
      ref={f.ref as Ref<HTMLButtonElement>}
      type="button"
      className={`tv-genre-filter__chip ${active ? 'is-active' : ''} ${f.className}`.trim()}
      onClick={onSelect}
      tabIndex={f.tabIndex}
    >
      {label}
    </button>
  );
}

export function TvGenreFilter({ generos, value, onChange }: Props) {
  if (!generos.length) return null;

  return (
    <div className="tv-genre-filter" role="group" aria-label="Filtrar por gênero">
      <GenreChip
        focusId="genre:0"
        order={0}
        label="Todos"
        active={!value}
        onSelect={() => onChange(null)}
      />
      {generos.map((g, i) => (
        <GenreChip
          key={g.id}
          focusId={`genre:${i + 1}`}
          order={i + 1}
          label={g.nome}
          active={value === g.slug}
          onSelect={() => onChange(g.slug)}
        />
      ))}
    </div>
  );
}